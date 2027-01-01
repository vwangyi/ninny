import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';

const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
const commitPatchCache = new Map();
const commitTreeCache = new Map();

export function runGit(args, { input } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, {
      cwd: ROOT_DIR,
      stdio: ['pipe', 'pipe', 'pipe'],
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
    child.once('close', (code, signal) => {
      resolve({ code, signal, stdout, stderr });
    });
    child.stdin.end(input ?? '');
  });
}

export function runGitInherit(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('git', args, {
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

export async function getCurrentBranch() {
  const result = await runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
  if (result.code !== 0) {
    throw new Error(`无法获取当前分支：${result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

export async function getStatusPorcelain() {
  const result = await runGit(['status', '--porcelain']);
  if (result.code !== 0) {
    throw new Error(`git status 失败：${result.stderr.trim()}`);
  }
  return result.stdout;
}

export async function getLocalBranches() {
  const result = await runGit([
    'for-each-ref',
    '--format=%(refname:short)%00%(upstream)%00%(objectname)',
    'refs/heads',
  ]);
  if (result.code !== 0) {
    throw new Error(`读取本地分支失败：${result.stderr.trim()}`);
  }
  return result.stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .map(line => {
      const [name, upstream, oid] = line.split('\0');
      return { name, upstream, oid };
    })
    .filter(branch => branch.name);
}

export async function getRemoteRefs() {
  const result = await runGit([
    'for-each-ref',
    '--format=%(refname)',
    'refs/remotes',
  ]);
  if (result.code !== 0) {
    throw new Error(`读取远程分支失败：${result.stderr.trim()}`);
  }
  return new Set(result.stdout.split(/\r?\n/).filter(Boolean));
}

export async function getWorktreeBranches() {
  const result = await runGit(['worktree', 'list', '--porcelain']);
  if (result.code !== 0) {
    throw new Error(`读取 worktree 失败：${result.stderr.trim()}`);
  }
  const branches = new Set();
  for (const line of result.stdout.split(/\r?\n/)) {
    if (!line.startsWith('branch ')) continue;
    branches.add(line.slice('branch '.length).replace(/^refs\/heads\//, ''));
  }
  return branches;
}

export async function isAncestor(ref, baseRef) {
  const result = await runGit(['merge-base', '--is-ancestor', ref, baseRef]);
  if (result.code === 0) return true;
  if (result.code === 1) return false;
  throw new Error(`判断分支合并状态失败：${result.stderr.trim()}`);
}

export async function getMergeBase(left, right) {
  const result = await runGit(['merge-base', left, right]);
  if (result.code !== 0) return null;
  return result.stdout.trim() || null;
}

export async function getCommits(range) {
  const result = await runGit(['rev-list', '--no-merges', range]);
  if (result.code !== 0) {
    throw new Error(`读取提交列表失败：${result.stderr.trim()}`);
  }
  return result.stdout.split(/\r?\n/).filter(Boolean);
}

async function computePatchId(diffText) {
  if (!diffText.trim()) return null;
  const result = await runGit(['patch-id', '--stable'], { input: diffText });
  if (result.code !== 0) return null;
  return result.stdout.trim().split(/\s+/)[0] || null;
}

export async function getCommitPatchId(sha) {
  if (commitPatchCache.has(sha)) return commitPatchCache.get(sha);
  const diff = await runGit([
    'show',
    '--no-color',
    '--format=',
    '--patch',
    '--no-ext-diff',
    sha,
  ]);
  if (diff.code !== 0) {
    throw new Error(`读取提交 ${sha} 的 diff 失败：${diff.stderr.trim()}`);
  }
  const patchId = await computePatchId(diff.stdout);
  commitPatchCache.set(sha, patchId);
  return patchId;
}

export async function getRangePatchId(base, ref) {
  const diff = await runGit(['diff', '--no-color', '--no-ext-diff', base, ref]);
  if (diff.code !== 0) {
    throw new Error(`读取范围 diff 失败：${diff.stderr.trim()}`);
  }
  return computePatchId(diff.stdout);
}

export async function getCommitTree(sha) {
  if (commitTreeCache.has(sha)) return commitTreeCache.get(sha);
  const result = await runGit(['rev-parse', `${sha}^{tree}`]);
  if (result.code !== 0) {
    throw new Error(`读取提交 ${sha} 的 tree 失败：${result.stderr.trim()}`);
  }
  const tree = result.stdout.trim();
  commitTreeCache.set(sha, tree);
  return tree;
}

export async function getTree(ref) {
  const result = await runGit(['rev-parse', `${ref}^{tree}`]);
  if (result.code !== 0) {
    throw new Error(`读取 ${ref} 的 tree 失败：${result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

export async function getBranchSubject(branch) {
  const result = await runGit([
    'log',
    '-1',
    '--format=%s',
    `refs/heads/${branch}`,
  ]);
  return result.code === 0 ? result.stdout.trim() : '';
}

export async function getBranchOid(branch) {
  const result = await runGit([
    'rev-parse',
    '--verify',
    `refs/heads/${branch}`,
  ]);
  if (result.code !== 0) {
    throw new Error(`分支不存在：${branch}`);
  }
  return result.stdout.trim();
}

export async function branchExists(name) {
  const result = await runGit([
    'show-ref',
    '--verify',
    '--quiet',
    `refs/heads/${name}`,
  ]);
  return result.code === 0;
}

export async function getBranchDescription(branch) {
  const result = await runGit([
    'config',
    '--get',
    `branch.${branch}.description`,
  ]);
  return result.code === 0 ? result.stdout.trim() : '';
}

export async function setBranchDescription(branch, description) {
  const result = await runGit([
    'config',
    `branch.${branch}.description`,
    description,
  ]);
  if (result.code !== 0) {
    throw new Error(`设置分支描述失败：${result.stderr.trim()}`);
  }
}

export async function getCommonGitDir() {
  const result = await runGit(['rev-parse', '--git-common-dir']);
  if (result.code !== 0) {
    throw new Error(`获取 Git 目录失败：${result.stderr.trim()}`);
  }
  return path.resolve(ROOT_DIR, result.stdout.trim());
}

export async function updateRef(ref, oid) {
  const result = await runGit(['update-ref', ref, oid]);
  if (result.code !== 0) {
    throw new Error(`创建归档引用失败：${result.stderr.trim()}`);
  }
}

export async function deleteRef(ref) {
  const result = await runGit(['update-ref', '-d', ref]);
  if (result.code !== 0) {
    throw new Error(`删除归档引用失败：${result.stderr.trim()}`);
  }
}

export async function deleteBranch(name, force = false) {
  return runGit(['branch', force ? '-D' : '-d', name]);
}

export async function createBranch(name, oid) {
  const result = await runGit(['branch', name, oid]);
  if (result.code !== 0) {
    throw new Error(`创建分支失败：${result.stderr.trim()}`);
  }
}

export async function pullDev() {
  const result = await runGitInherit(['pull', '--ff-only', '--prune']);
  if (result.signal) {
    throw new Error(`git pull 被信号 ${result.signal} 中断`);
  }
  if (result.code !== 0) {
    throw new Error(`git pull 失败（退出码 ${result.code}）`);
  }
}
