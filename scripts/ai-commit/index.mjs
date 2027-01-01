import { loadAiCommitConfig } from './config.mjs';
import { collectStagedContext } from './git.mjs';
import { getProvider } from './provider.mjs';
import { buildPromptMessages } from './prompt.mjs';
import { parseAiCommitResponse, validateWithCommitlint } from './validate.mjs';

const MAX_ATTEMPTS = 2;

export async function generateCommitMessage() {
  const config = await loadAiCommitConfig();
  const context = await collectStagedContext();
  const provider = getProvider(config.provider);
  const messages = buildPromptMessages(context, config);
  let lastError;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let raw;
    try {
      raw = await provider.generate({ messages, config });
    } catch (error) {
      throw new Error(`AI 请求失败：${error.message}`);
    }

    try {
      const candidate = parseAiCommitResponse(raw, config);
      const lint = await validateWithCommitlint(
        candidate.message,
        config.rootDir,
      );
      if (!lint.valid) {
        throw new Error(`commitlint 校验失败：\n${lint.output || '未知错误'}`);
      }
      return candidate.message;
    } catch (error) {
      lastError = error;
      if (attempt >= MAX_ATTEMPTS) break;
      console.warn(`⚠️ AI 生成结果无效，正在重试一次：${error.message}`);
      messages.push({ role: 'assistant', content: raw });
      messages.push({
        role: 'user',
        content: `上一次结果无效：${error.message}\n请严格按规则重新生成，只返回一个 JSON 对象。`,
      });
    }
  }

  throw lastError;
}
