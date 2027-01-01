import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const SCOPE_RE = /^[a-z][a-z0-9-]*$/;
const CHINESE_RE = /[\u3400-\u9fff]/;
const MEANINGLESS_SCOPES = new Set([
  'misc',
  'other',
  'general',
  'all',
  'update',
  'changes',
]);

export function parseAiCommitResponse(raw, config) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('AI 返回了空内容。');
  }

  let text = raw.trim();
  if (text.startsWith('```')) {
    text = text
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('AI 返回的不是有效的 JSON。');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('AI 返回的 JSON 必须是对象。');
  }

  const type = typeof data.type === 'string' ? data.type.trim() : '';
  if (!config.allowedTypes.includes(type)) {
    throw new Error(
      `type "${type || '(空)'}" 不在允许列表中：${config.allowedTypes.join('、')}`,
    );
  }

  let scope = data.scope;
  if (scope === null || scope === undefined) scope = '';
  if (typeof scope !== 'string') {
    throw new Error('scope 必须是字符串或 null。');
  }
  scope = scope.trim();
  if (scope) {
    if (!SCOPE_RE.test(scope)) {
      throw new Error(
        `scope "${scope}" 不符合规范：只能使用小写英文、数字和连字符，且必须以字母开头。`,
      );
    }
    if (
      !config.configuredScopes.includes(scope) &&
      MEANINGLESS_SCOPES.has(scope)
    ) {
      throw new Error(`scope "${scope}" 语义不明确，请省略 scope。`);
    }
  }

  const subject = typeof data.subject === 'string' ? data.subject.trim() : '';
  if (!subject) {
    throw new Error('subject 不能为空。');
  }
  if (/[\r\n]/.test(subject)) {
    throw new Error('subject 只能是一行，不能换行。');
  }
  if (/[.。]$/.test(subject)) {
    throw new Error('subject 结尾不要加句号。');
  }
  if (!CHINESE_RE.test(subject)) {
    throw new Error('subject 必须使用中文。');
  }

  const message = `${type}${scope ? `(${scope})` : ''}: ${subject}`;
  return { type, scope, subject, message };
}

function runCommitlint(message, rootDir) {
  let cliPath;
  try {
    cliPath = path.join(
      path.dirname(require.resolve('@commitlint/cli')),
      'cli.js',
    );
  } catch (error) {
    return Promise.reject(
      new Error(`无法找到 @commitlint/cli：${error.message}`),
    );
  }

  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliPath], {
      cwd: rootDir,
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
    child.once('close', code => {
      resolve({
        valid: code === 0,
        output: `${stdout}${stderr}`.trim(),
      });
    });
    child.stdin.end(message);
  });
}

export async function validateWithCommitlint(message, rootDir) {
  return runCommitlint(message, rootDir);
}
