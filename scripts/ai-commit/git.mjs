import { spawn } from 'node:child_process';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const EXCLUDED_DIFF_PATHS = [
  'pnpm-lock.yaml',
  '**/pnpm-lock.yaml',
  'package-lock.json',
  '**/package-lock.json',
  'yarn.lock',
  '**/yarn.lock',
];

function runGit(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, FORCE_COLOR: '0' },
    });
    let stdout = '';
    let stderr = '';

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      stdout += chunk;
    });
    child.stderr.on('data', chunk => {
      stderr += chunk;
    });
    child.once('error', reject);
    child.once('close', code => {
      resolve({ code, stdout, stderr });
    });
  });
}

function parseStagedFiles(nameStatusOutput) {
  return nameStatusOutput
    .split(/\r?\n/)
    .filter(Boolean)
    .map(line => {
      const [status, ...paths] = line.split('\t');
      return { status, path: paths.at(-1) ?? '' };
    })
    .filter(file => file.path);
}

function isSensitiveFile(filePath) {
  const baseName = path.posix.basename(filePath);
  if (baseName === '.env' || baseName.startsWith('.env.')) {
    return baseName !== '.env.example';
  }
  return (
    /\.(pem|key|p12|pfx)$/i.test(baseName) ||
    /^id_(rsa|ed25519)(\.pub)?$/.test(baseName) ||
    baseName === 'credentials.json'
  );
}

export async function getGitDir() {
  const result = await runGit(['rev-parse', '--absolute-git-dir']);
  if (result.code !== 0) {
    throw new Error(`获取 git 目录失败：${result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

export async function collectStagedContext() {
  const nameStatus = await runGit(['diff', '--cached', '--name-status']);
  if (nameStatus.code !== 0) {
    throw new Error(`git diff 失败：${nameStatus.stderr.trim()}`);
  }
  if (!nameStatus.stdout.trim()) {
    throw new Error('没有已暂存的改动，请先手动执行 git add。');
  }

  const files = parseStagedFiles(nameStatus.stdout);
  const sensitiveFiles = files.map(file => file.path).filter(isSensitiveFile);
  if (sensitiveFiles.length > 0) {
    throw new Error(
      `检测到可能包含敏感信息的暂存文件：${sensitiveFiles.join('、')}。已停止 AI 提交，请先取消暂存这些文件。`,
    );
  }

  const stat = await runGit(['diff', '--cached', '--stat']);
  if (stat.code !== 0) {
    throw new Error(`git diff --stat 失败：${stat.stderr.trim()}`);
  }

  const diffArgs = ['diff', '--cached', '--no-color', '--unified=3', '--', '.'];
  for (const pattern of EXCLUDED_DIFF_PATHS) {
    diffArgs.push(`:(exclude,glob)${pattern}`);
  }
  const diff = await runGit(diffArgs);
  if (diff.code !== 0) {
    throw new Error(`git diff 失败：${diff.stderr.trim()}`);
  }

  const recent = await runGit(['log', '-10', '--pretty=format:%s']);
  const recentMessages =
    recent.code === 0
      ? recent.stdout
          .split(/\r?\n/)
          .map(line => line.trim())
          .filter(Boolean)
      : [];

  return {
    files,
    stat: stat.stdout.trim(),
    diff: diff.stdout,
    recentMessages,
  };
}
