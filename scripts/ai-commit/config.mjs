import { createHash } from 'node:crypto';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const DEFAULT_PROVIDER = 'deepseek';
const DEFAULT_BASE_URL = 'https://api.deepseek.com';
const DEFAULT_MODEL = 'deepseek-flash';
const DEFAULT_LANGUAGE = 'zh-CN';
const DEFAULT_MAX_DIFF_CHARS = 30_000;

function loadEnvFile() {
  try {
    process.loadEnvFile(path.join(ROOT_DIR, '.env'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export async function loadAiCommitConfig() {
  loadEnvFile();

  const maxDiffRaw = process.env.AI_COMMIT_MAX_DIFF_CHARS?.trim();
  const maxDiffChars = maxDiffRaw ? Number(maxDiffRaw) : DEFAULT_MAX_DIFF_CHARS;
  if (!Number.isInteger(maxDiffChars) || maxDiffChars < 1000) {
    throw new Error('AI_COMMIT_MAX_DIFF_CHARS 必须是大于等于 1000 的整数。');
  }

  const commitlintUrl = pathToFileURL(
    path.join(ROOT_DIR, 'commitlint.config.js'),
  ).href;
  const commitlintModule = await import(commitlintUrl);
  const commitlintConfig = commitlintModule.default ?? commitlintModule;
  const typeEnum = commitlintConfig.rules?.['type-enum']?.[2];
  const promptTypes = (commitlintConfig.prompt?.types ?? [])
    .map(item => (typeof item === 'string' ? item : item.value))
    .filter(Boolean);
  const allowedTypes = Array.isArray(typeEnum) ? typeEnum : promptTypes;
  const configuredScopes = (commitlintConfig.prompt?.scopes ?? [])
    .filter(scope => typeof scope === 'string' && scope.trim())
    .map(scope => scope.trim());

  if (allowedTypes.length === 0) {
    throw new Error('commitlint 配置中没有可用的 type。');
  }

  // commitlint 规则也参与缓存 key，规则变化时旧缓存自动失效。
  const commitlintFingerprint = createHash('sha256')
    .update(
      JSON.stringify({
        rules: commitlintConfig.rules ?? {},
        promptTypes,
        configuredScopes,
      }),
    )
    .digest('hex');

  return {
    rootDir: ROOT_DIR,
    provider: process.env.AI_COMMIT_PROVIDER?.trim() || DEFAULT_PROVIDER,
    baseUrl: process.env.AI_COMMIT_BASE_URL?.trim() || DEFAULT_BASE_URL,
    model: process.env.AI_COMMIT_MODEL?.trim() || DEFAULT_MODEL,
    language: process.env.AI_COMMIT_LANGUAGE?.trim() || DEFAULT_LANGUAGE,
    maxDiffChars,
    allowedTypes,
    configuredScopes,
    commitlintFingerprint,
  };
}
