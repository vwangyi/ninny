/**
 * pnpm commit 的包装脚本：
 * - pnpm commit                  保持原来的交互式 git-cz
 * - pnpm commit -m "message"     非交互提交，直接执行 git commit
 * - pnpm commit:ai               AI 生成中文 commit message 并自动提交
 * - pnpm commit:ai --dry-run     只预览 AI 生成的 message，不提交
 * - pnpm commit:ai --refresh     忽略缓存，强制重新调用 AI
 *
 * 可以执行 pnpm commit:ai --dry-run 进行预览，再 pnpm commit:ai。
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
let args = process.argv.slice(2);
if (args[0] === '--') args = args.slice(1);

const aiMode = args.includes('--ai');
const dryRun = args.includes('--dry-run');
const refresh = args.includes('--refresh');
const hasMessage = args.some(
  arg => /^-[a-zA-Z]*m/.test(arg) || /^--message(=.*)?$/.test(arg),
);

function runCommand(command, commandArgs) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, commandArgs, {
      cwd: ROOT_DIR,
      stdio: 'inherit',
      env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? '1' },
    });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      resolve({ code, signal });
    });
  });
}

async function runAiCommit() {
  const unknownArgs = args.filter(
    arg => !['--ai', '--dry-run', '--refresh'].includes(arg),
  );
  if (unknownArgs.length > 0) {
    throw new Error(`commit:ai 不支持这些参数：${unknownArgs.join(' ')}`);
  }

  const { generateCommitMessage } = await import('./ai-commit/index.mjs');
  // --refresh 忽略旧缓存；默认优先复用同一份 staged 改动的 message。
  const { message, cacheHit } = await generateCommitMessage({ refresh });

  if (cacheHit) {
    console.log('\n✅ 命中 AI commit 缓存，未调用 DeepSeek');
  }

  if (dryRun) {
    console.log('\nAI 生成的 commit message：');
    console.log(message);
    console.log(
      '\n可以执行 pnpm commit:ai --dry-run 进行预览，再 pnpm commit:ai',
    );
    console.log('当前是 --dry-run 模式，不会创建提交。');
    return;
  }

  console.log(`\n🤖 AI 生成的 commit message：\n${message}\n`);
  const result = await runCommand('git', ['commit', '-m', message]);
  if (result.signal) {
    throw new Error(`git commit 被信号 ${result.signal} 中断`);
  }
  if (result.code !== 0) {
    throw new Error(`git commit 失败（退出码 ${result.code}）`);
  }
  // 提交成功后才清缓存；提交失败会把缓存保留给下一次重试。
  try {
    const { clearAiCommitCache } = await import('./ai-commit/cache.mjs');
    await clearAiCommitCache();
  } catch (error) {
    console.warn(`⚠️ 清理 AI commit 缓存失败：${error.message}`);
  }
  console.log('✅ 已使用 AI 生成的 commit message 完成提交。');
}

async function runOriginalCommit() {
  let command = process.execPath;
  let commandArgs = [
    path.resolve(ROOT_DIR, 'node_modules/commitizen/bin/git-cz.js'),
    ...args,
  ];
  if (hasMessage) {
    command = 'git';
    commandArgs = ['commit', ...args];
  }

  try {
    const result = await runCommand(command, commandArgs);
    if (result.signal) {
      console.error(`❌ commit 被信号 ${result.signal} 中断`);
      process.exitCode = 1;
      return;
    }
    process.exitCode = result.code ?? 1;
  } catch (error) {
    console.error(`❌ 无法执行提交命令：${error.message}`);
    process.exitCode = 1;
  }
}

if (aiMode) {
  try {
    await runAiCommit();
  } catch (error) {
    console.error('\n❌ AI 自动提交失败');
    console.error(error.message);
    console.error('\n需要手动commit 或 检查后重试 commit:ai');
    process.exitCode = 1;
  }
} else if (dryRun || refresh) {
  console.error('❌ --dry-run / --refresh 只能和 --ai 一起使用。');
  process.exitCode = 1;
} else {
  await runOriginalCommit();
}
