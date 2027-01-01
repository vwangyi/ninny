/**
 * pnpm commit 的包装脚本：
 * - pnpm commit                  保持原来的交互式 git-cz
 * - pnpm commit -m "message"     非交互提交，直接执行 git commit
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
let args = process.argv.slice(2);
if (args[0] === '--') args = args.slice(1);

const hasMessage = args.some(
  arg => /^-[a-zA-Z]*m/.test(arg) || /^--message(=.*)?$/.test(arg),
);

let command = process.execPath;
let commandArgs = [
  path.resolve(ROOT_DIR, 'node_modules/commitizen/bin/git-cz.js'),
  ...args,
];
if (hasMessage) {
  command = 'git';
  commandArgs = ['commit', ...args];
}

const child = spawn(command, commandArgs, {
  cwd: ROOT_DIR,
  stdio: 'inherit',
  env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? '1' },
});

child.once('error', error => {
  console.error(`❌ 无法执行提交命令：${error.message}`);
  process.exitCode = 1;
});
child.once('close', (code, signal) => {
  if (signal) {
    console.error(`❌ commit 被信号 ${signal} 中断`);
    process.exitCode = 1;
    return;
  }
  process.exitCode = code ?? 1;
});
