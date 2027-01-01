import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getGitDir } from './git.mjs';

const CACHE_VERSION = 1;
const CACHE_FILE_NAME = 'ai-commit-cache.json';

export function createCacheKey(payload) {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

async function getCachePath() {
  // 放在当前仓库的 Git 元数据目录，不进入工作区，也不会被提交。
  return path.join(await getGitDir(), CACHE_FILE_NAME);
}

export async function readCachedMessage(key) {
  let raw;
  try {
    raw = await fs.readFile(await getCachePath(), 'utf8');
  } catch {
    return null;
  }

  try {
    const cached = JSON.parse(raw);
    if (
      cached?.version !== CACHE_VERSION ||
      cached.key !== key ||
      typeof cached.message !== 'string'
    ) {
      return null;
    }
    return cached.message;
  } catch {
    return null;
  }
}

export async function writeCachedMessage(key, message) {
  const cachePath = await getCachePath();
  await fs.writeFile(
    cachePath,
    `${JSON.stringify(
      {
        version: CACHE_VERSION,
        key,
        message,
        createdAt: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
}

export async function clearAiCommitCache() {
  try {
    await fs.unlink(await getCachePath());
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}
