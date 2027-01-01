import { loadAiCommitConfig } from './config.mjs';
import { collectStagedContext } from './git.mjs';
import { getProvider } from './provider.mjs';
import { buildPromptMessages } from './prompt.mjs';
import { parseAiCommitResponse, validateWithCommitlint } from './validate.mjs';
import {
  createCacheKey,
  readCachedMessage,
  writeCachedMessage,
} from './cache.mjs';

const MAX_ATTEMPTS = 2;
const PROMPT_VERSION = 1;

export async function generateCommitMessage({ refresh = false } = {}) {
  const config = await loadAiCommitConfig();
  const context = await collectStagedContext();
  const provider = getProvider(config.provider);
  const messages = buildPromptMessages(context, config);
  const cacheKey = createCacheKey({
    version: PROMPT_VERSION,
    provider: config.provider,
    baseUrl: config.baseUrl,
    model: config.model,
    language: config.language,
    maxDiffChars: config.maxDiffChars,
    allowedTypes: config.allowedTypes,
    configuredScopes: config.configuredScopes,
    commitlintFingerprint: config.commitlintFingerprint,
    messages,
  });
  let lastError;

  // 默认优先使用同一份 staged 内容上次生成的 message，--refresh 时跳过缓存。
  if (!refresh) {
    const cachedMessage = await readCachedMessage(cacheKey);
    if (cachedMessage) {
      return { message: cachedMessage, cacheHit: true };
    }
  }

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
      try {
        await writeCachedMessage(cacheKey, candidate.message);
      } catch (error) {
        console.warn(`⚠️ 写入 AI commit 缓存失败：${error.message}`);
      }
      return { message: candidate.message, cacheHit: false };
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
