import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  branchExists,
  createBranch,
  deleteRef,
  getBranchDescription,
  getBranchOid,
  getCommonGitDir,
  setBranchDescription,
  updateRef,
} from './git.mjs';

const ARCHIVE_VERSION = 1;
const ARCHIVE_REF_PREFIX = 'refs/branch-clean-archive/';

const getArchiveRef = id => `${ARCHIVE_REF_PREFIX}${id}`;

async function getStatePath() {
  return path.join(await getCommonGitDir(), 'branch-clean', 'archive.json');
}

async function readArchiveState() {
  const statePath = await getStatePath();
  let raw;
  try {
    raw = await fs.readFile(statePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      return { version: ARCHIVE_VERSION, entries: [] };
    }
    throw error;
  }

  let state;
  try {
    state = JSON.parse(raw);
  } catch {
    throw new Error(`归档元数据损坏，请手动检查：${statePath}`);
  }
  if (state?.version !== ARCHIVE_VERSION || !Array.isArray(state.entries)) {
    throw new Error(`归档元数据版本不支持，请手动检查：${statePath}`);
  }
  for (const entry of state.entries) {
    if (
      !entry ||
      typeof entry.id !== 'string' ||
      !/^\d+-[0-9a-f]{8}$/.test(entry.id) ||
      typeof entry.branch !== 'string' ||
      !entry.branch ||
      typeof entry.oid !== 'string' ||
      !/^[0-9a-f]{40,64}$/i.test(entry.oid) ||
      Number.isNaN(Date.parse(entry.expiresAt))
    ) {
      throw new Error(`归档元数据损坏，请手动检查：${statePath}`);
    }
  }
  return state;
}

async function writeArchiveState(state) {
  const statePath = await getStatePath();
  await fs.mkdir(path.dirname(statePath), { recursive: true });
  const tempPath = `${statePath}.tmp`;
  await fs.writeFile(tempPath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  await fs.rename(tempPath, statePath);
}

export async function listArchiveEntries() {
  return (await readArchiveState()).entries;
}

export async function archiveBranch({ branch, kind, reason, retentionDays }) {
  const oid = await getBranchOid(branch);
  const description = await getBranchDescription(branch);
  const id = `${Date.now()}-${randomBytes(4).toString('hex')}`;
  const ref = getArchiveRef(id);
  const archivedAt = new Date();
  const expiresAt = new Date(
    archivedAt.getTime() + retentionDays * 24 * 60 * 60 * 1000,
  );
  const entry = {
    id,
    branch,
    oid,
    description,
    kind,
    reason,
    archivedAt: archivedAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  };

  // 先创建归档引用，再写元数据；任何一步失败都不能删除原分支。
  await updateRef(ref, oid);
  try {
    const state = await readArchiveState();
    state.entries.push(entry);
    await writeArchiveState(state);
  } catch (error) {
    await deleteRef(ref).catch(() => {});
    throw error;
  }
  return entry;
}

export async function removeArchiveEntry(entry) {
  await deleteRef(getArchiveRef(entry.id));
  const state = await readArchiveState();
  state.entries = state.entries.filter(item => item.id !== entry.id);
  await writeArchiveState(state);
}

export async function purgeExpiredArchives(now = Date.now()) {
  const state = await readArchiveState();
  const purged = [];
  const failed = [];
  const remaining = [];

  for (const entry of state.entries) {
    if (Date.parse(entry.expiresAt) > now) {
      remaining.push(entry);
      continue;
    }
    try {
      await deleteRef(getArchiveRef(entry.id));
      purged.push(entry);
    } catch (error) {
      failed.push({ entry, error });
      remaining.push(entry);
    }
  }

  if (purged.length > 0) {
    state.entries = remaining;
    await writeArchiveState(state);
  }
  return { purged, failed };
}

async function chooseRestoreName(originalName) {
  if (!(await branchExists(originalName))) return originalName;
  for (let index = 1; ; index++) {
    const candidate = `${originalName}-restored-${index}`;
    if (!(await branchExists(candidate))) return candidate;
  }
}

export async function restoreArchiveEntry(entry) {
  const targetName = await chooseRestoreName(entry.branch);
  await createBranch(targetName, entry.oid);

  const warnings = [];
  if (entry.description) {
    try {
      await setBranchDescription(targetName, entry.description);
    } catch (error) {
      warnings.push(`恢复分支描述失败：${error.message}`);
    }
  }

  try {
    await removeArchiveEntry(entry);
  } catch (error) {
    warnings.push(`恢复成功，但清理归档记录失败：${error.message}`);
  }
  return { branch: targetName, warnings };
}
