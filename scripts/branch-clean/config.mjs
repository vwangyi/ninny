import path from 'node:path';
import process from 'node:process';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const DEFAULT_RETENTION_DAYS = 3;

function loadEnvFile() {
  try {
    process.loadEnvFile(path.join(ROOT_DIR, '.env'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export function loadRetentionDays() {
  loadEnvFile();
  const raw = process.env.BRANCH_CLEAN_RETENTION_DAYS?.trim();
  if (!raw) return DEFAULT_RETENTION_DAYS;

  const days = Number(raw);
  if (!Number.isInteger(days) || days <= 0) {
    throw new Error('BRANCH_CLEAN_RETENTION_DAYS 必须是大于 0 的整数天数。');
  }
  return days;
}
