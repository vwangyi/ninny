/**
 * 清理已经合并进 dev 的本地功能分支。
 *
 * 用法：
 *   pnpm branch:clean               交互式选择并删除
 *   pnpm branch:clean --restore     恢复保留期内的归档分支
 *   pnpm branch:clean --purge       清理已过保留期的归档
 */
import { Separator } from '@inquirer/core';
import process from 'node:process';
import {
  archiveBranch,
  listArchiveEntries,
  purgeExpiredArchives,
  removeArchiveEntry,
  restoreArchiveEntry,
} from './branch-clean/archive.mjs';
import { loadRetentionDays } from './branch-clean/config.mjs';
import { findCleanupCandidates } from './branch-clean/detect.mjs';
import {
  deleteBranch,
  getBranchOid,
  getCurrentBranch,
  getStatusPorcelain,
  pullDev,
} from './branch-clean/git.mjs';
import { multiSelect, spaceSelect } from './branch-clean/prompts.mjs';

const DEV_BRANCH = 'dev';

let args = process.argv.slice(2);
if (args[0] === '--') args = args.slice(1);

function parseMode() {
  if (args.includes('--help') || args.includes('-h')) return 'help';
  if (args.length === 0) return 'clean';
  if (args.length === 1 && args[0] === '--purge') return 'purge';
  if (args.length === 1 && args[0] === '--restore') return 'restore';
  throw new Error(
    `不支持的参数：${args.join(' ')}。可用参数：--restore、--purge、--help`,
  );
}

function printHelp() {
  console.log(`
清理已经合并进 dev 的本地功能分支

用法：
  pnpm branch:clean              交互式选择并删除
  pnpm branch:clean --restore    恢复保留期内的归档分支
  pnpm branch:clean --purge      清理已过保留期的归档

说明：
  - 只能在 dev 分支上执行
  - 工作区必须干净
  - 只在远程分支已删除且本地已合并/疑似已合并时列出
  - 删除前先写入本地归档，默认保留 3 天
  - 保留天数在 .env 中通过 BRANCH_CLEAN_RETENTION_DAYS 配置
`);
}

async function ensureDevAndClean() {
  const current = await getCurrentBranch();
  if (current !== DEV_BRANCH) {
    throw new Error(
      `当前分支是 ${current === 'HEAD' ? 'detached HEAD' : current}，只能在 ${DEV_BRANCH} 上执行 pnpm branch:clean。`,
    );
  }
  const status = await getStatusPorcelain();
  if (status.trim()) {
    throw new Error(
      '当前工作区有未提交的修改，请先提交或处理这些修改，再执行 pnpm branch:clean。',
    );
  }
}

function formatDate(value) {
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

function formatRemaining(expiresAt) {
  const totalMinutes = Math.max(
    0,
    Math.ceil((Date.parse(expiresAt) - Date.now()) / 60_000),
  );
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  const parts = [];
  if (days > 0) parts.push(`${days} 天`);
  if (hours > 0) parts.push(`${hours} 小时`);
  if (minutes > 0) parts.push(`${minutes} 分钟`);
  return parts.join(' ') || '不足 1 分钟';
}

function makeConfirmChoices(confirmLabel) {
  return [
    { name: confirmLabel, value: true, short: confirmLabel },
    { name: '取消', value: false, short: '取消' },
  ];
}

function branchHint(branch) {
  const subject = branch.subject.slice(0, 70);
  return `${branch.oid.slice(0, 7)} ${subject}`.trim();
}

async function handleClean() {
  const retentionDays = loadRetentionDays();
  await pullDev();

  const purgeResult = await purgeExpiredArchives();
  if (purgeResult.purged.length > 0) {
    console.log(`🧹 已自动清理 ${purgeResult.purged.length} 个过期归档。`);
  }
  for (const { entry, error } of purgeResult.failed) {
    console.error(`⚠️ 清理过期归档 ${entry.branch} 失败：${error.message}`);
  }

  const { confirmed, suspected } = await findCleanupCandidates(DEV_BRANCH);
  if (confirmed.length === 0 && suspected.length === 0) {
    console.log('没有可清理的本地功能分支。');
    if (purgeResult.failed.length > 0) process.exitCode = 1;
    return;
  }

  const allCandidates = new Map(
    [...confirmed, ...suspected].map(item => [item.name, item]),
  );
  const choices = [];
  if (confirmed.length > 0) {
    choices.push(new Separator('已确认合并（默认已选中）'));
    for (const item of confirmed) {
      choices.push({
        name: item.name,
        value: item.name,
        hint: branchHint(item),
        checked: true,
        kind: item.kind,
      });
    }
  }
  if (suspected.length > 0) {
    choices.push(new Separator('疑似已合并（需人工确认后手动选中）'));
    for (const item of suspected) {
      choices.push({
        name: item.name,
        value: item.name,
        hint: branchHint(item),
        checked: false,
        kind: item.kind,
        reason: item.reason,
      });
    }
  }

  const selectedNames = await multiSelect({
    message: '请选择要删除的本地分支',
    choices,
    pageSize: 15,
  });
  if (selectedNames.length === 0) {
    console.log('未选择任何分支，已取消。');
    return;
  }

  const selected = selectedNames.map(name => allCandidates.get(name));
  const confirmedSelected = selected.filter(item => item.kind === 'confirmed');
  const suspectedSelected = selected.filter(item => item.kind === 'suspected');

  console.log('\n即将删除以下本地分支：');
  if (confirmedSelected.length > 0) {
    console.log('已确认合并（git branch -d）：');
    for (const item of confirmedSelected) console.log(`  - ${item.name}`);
  }
  if (suspectedSelected.length > 0) {
    console.log('疑似已合并（已人工确认，git branch -D）：');
    for (const item of suspectedSelected) {
      console.log(`  - ${item.name}（${item.reason}）`);
    }
  }
  console.log(
    `\n删除前会先写入本地归档，默认保留 ${retentionDays} 天，可通过 pnpm branch:clean --restore 恢复。`,
  );

  const confirmedDelete = await spaceSelect({
    message: '确认删除以上分支？',
    choices: makeConfirmChoices('确认删除'),
    default: false,
  });
  if (!confirmedDelete) {
    console.log('已取消，未删除任何分支。');
    return;
  }

  let failedCount = 0;
  for (const item of selected) {
    try {
      const currentOid = await getBranchOid(item.name);
      if (currentOid !== item.oid) {
        throw new Error('分支内容在扫描后发生变化，已跳过');
      }

      const archiveEntry = await archiveBranch({
        branch: item.name,
        kind: item.kind,
        reason: item.reason,
        retentionDays,
      });
      try {
        const result = await deleteBranch(item.name, item.kind === 'suspected');
        if (result.code !== 0) {
          throw new Error(
            result.stderr.trim() ||
              `git branch 删除失败（退出码 ${result.code}）`,
          );
        }
      } catch (error) {
        await removeArchiveEntry(archiveEntry).catch(cleanupError => {
          console.warn(
            `⚠️ 回滚 ${item.name} 的归档记录失败：${cleanupError.message}`,
          );
        });
        throw error;
      }

      console.log(
        `✅ 已删除本地分支：${item.name}（归档保留至 ${formatDate(archiveEntry.expiresAt)}）`,
      );
    } catch (error) {
      failedCount += 1;
      console.error(`❌ 删除 ${item.name} 失败，分支已保留：${error.message}`);
    }
  }

  if (failedCount > 0 || purgeResult.failed.length > 0) {
    process.exitCode = 1;
  } else {
    console.log('\n✅ 清理完成。');
  }
}

async function handlePurge() {
  const now = Date.now();
  const entries = await listArchiveEntries();
  const expired = entries.filter(entry => Date.parse(entry.expiresAt) <= now);
  if (expired.length === 0) {
    console.log('没有已过保留期的归档。');
    return;
  }

  console.log('\n以下归档已过保留期，将被永久清理：');
  for (const entry of expired) {
    console.log(
      `  - ${entry.branch}（归档于 ${formatDate(entry.archivedAt)}，过期于 ${formatDate(entry.expiresAt)}）`,
    );
  }
  const confirmed = await spaceSelect({
    message: '确认永久清理这些过期归档？',
    choices: makeConfirmChoices('确认清理'),
    default: false,
  });
  if (!confirmed) {
    console.log('已取消，未清理任何归档。');
    return;
  }

  const result = await purgeExpiredArchives(now);
  for (const entry of result.purged) {
    console.log(`✅ 已永久清理归档：${entry.branch}`);
  }
  for (const { entry, error } of result.failed) {
    console.error(`❌ 清理归档 ${entry.branch} 失败：${error.message}`);
  }
  if (result.failed.length > 0) process.exitCode = 1;
}

async function handleRestore() {
  const now = Date.now();
  const entries = await listArchiveEntries();
  const active = entries.filter(entry => Date.parse(entry.expiresAt) > now);
  const expiredCount = entries.length - active.length;
  if (active.length === 0) {
    console.log('没有可恢复的归档分支。');
    if (expiredCount > 0) {
      console.log(
        '存在已过保留期的归档，可执行 pnpm branch:clean --purge 清理。',
      );
    }
    return;
  }

  console.log('\n可恢复的归档分支：');
  if (expiredCount > 0) {
    console.log(`ℹ️ 另有 ${expiredCount} 个归档已过期，不在可恢复列表中。`);
  }

  const selectedIds = await multiSelect({
    message: '请选择要恢复的分支',
    choices: active.map(entry => ({
      name: entry.branch,
      value: entry.id,
      hint: `剩余 ${formatRemaining(entry.expiresAt)}`,
    })),
    pageSize: 15,
  });
  if (selectedIds.length === 0) {
    console.log('未选择任何归档，已取消。');
    return;
  }

  const selected = active.filter(entry => selectedIds.includes(entry.id));
  console.log('\n即将恢复以下分支：');
  for (const entry of selected) console.log(`  - ${entry.branch}`);
  const confirmed = await spaceSelect({
    message: '确认恢复以上分支？',
    choices: makeConfirmChoices('确认恢复'),
    default: false,
  });
  if (!confirmed) {
    console.log('已取消，未恢复任何分支。');
    return;
  }

  let failedCount = 0;
  for (const entry of selected) {
    try {
      const restored = await restoreArchiveEntry(entry);
      console.log(`✅ 已恢复分支：${restored.branch}`);
      for (const warning of restored.warnings) console.warn(`⚠️ ${warning}`);
    } catch (error) {
      failedCount += 1;
      console.error(`❌ 恢复 ${entry.branch} 失败：${error.message}`);
    }
  }
  if (failedCount > 0) process.exitCode = 1;
}

async function main() {
  const mode = parseMode();
  if (mode === 'help') {
    printHelp();
    return;
  }

  await ensureDevAndClean();
  if (mode === 'purge') {
    await handlePurge();
  } else if (mode === 'restore') {
    await handleRestore();
  } else {
    await handleClean();
  }
}

try {
  await main();
} catch (error) {
  if (error?.name === 'ExitPromptError') {
    console.log('\n已取消，未执行后续操作。');
  } else {
    console.error(`\n❌ ${error.message}`);
    process.exitCode = 1;
  }
}
