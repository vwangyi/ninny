/**
 * 统一发布 packages 下的子包。
 *
 * 用法：
 *   pnpm pkg:publish                  交互式选择版本类型
 *   pnpm pkg:publish patch            指定版本类型，确认后发布
 *   pnpm pkg:publish beta --dry-run   只预览，不修改 package.json，也不发布
 *   pnpm pkg:publish patch --yes      跳过确认（适合 CI）
 *
 * 通过 pnpm pkg:publish 运行时会先执行 git pull --ff-only 和 pnpm pkg:build，
 * 任一步失败都会终止流程，不会进入本脚本。
 *
 * 规则：
 * 1. 发布范围取自根 package.json 的 packages 字段（与 pkg-base 保持一致），private 包会跳过
 * 2. 所有子包以当前最高版本为基准，统一升级到同一个版本
 * 3. alpha / beta / rc 发布到同名 dist-tag，正式版发布到 latest
 * 4. 只修改 package.json 的 version 并逐个 pnpm publish
 * 5. 发布前自动执行 npm whoami，未登录时自动执行 npm login，登录失败则中止发布
 * 6. 发布成功后自动 git add .、pnpm commit -m、git push，任意一步失败都提示手动检查
 */
import { Separator, ValidationError, createPrompt } from '@inquirer/core';
import { isDownKey, isEnterKey, isSpaceKey, isUpKey } from '@inquirer/core';
import { useKeypress, useMemo, usePrefix, useState } from '@inquirer/core';
import { makeTheme } from '@inquirer/core';
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

const RELEASE_TYPES = ['alpha', 'beta', 'rc', 'major', 'minor', 'patch'];
const PRERELEASE_TYPES = ['alpha', 'beta', 'rc'];
const CHANNEL_RANK = { alpha: 0, beta: 1, rc: 2 };
const RELEASE_TYPE_ALIASES = new Map([
  ['alpha', 'alpha'],
  ['beta', 'beta'],
  ['rc', 'rc'],
  ['major', 'major'],
  ['minor', 'minor'],
  ['patch', 'patch'],
  ['大版本', 'major'],
  ['中版本', 'minor'],
  ['小版本', 'patch'],
]);
const RELEASE_MENU = [
  { type: 'alpha', label: '预发布 alpha' },
  { type: 'beta', label: '预发布 beta ' },
  { type: 'rc', label: '预发布 rc   ' },
  { type: 'patch', label: '小版本 patch' },
  { type: 'minor', label: '中版本 minor' },
  { type: 'major', label: '大版本 major' },
];

// https://semver.org/#is-there-a-suggested-regular-expression-regex-to-check-a-semver-string
const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/;

export function parseVersion(version) {
  const match = SEMVER_RE.exec(String(version));
  if (!match) {
    throw new Error(`无效的 semver 版本号：${version}`);
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  };
}

/** 按 semver 规则比较版本号，返回值与 Array#sort 的比较函数一致 */
export function compareVersions(a, b) {
  const left = typeof a === 'string' ? parseVersion(a) : a;
  const right = typeof b === 'string' ? parseVersion(b) : b;

  for (const key of ['major', 'minor', 'patch']) {
    if (left[key] !== right[key]) {
      return left[key] > right[key] ? 1 : -1;
    }
  }

  const leftPre = left.prerelease;
  const rightPre = right.prerelease;
  if (!leftPre.length && !rightPre.length) return 0;
  // 正式版高于同 base 的预发布版
  if (!leftPre.length) return 1;
  if (!rightPre.length) return -1;

  const length = Math.max(leftPre.length, rightPre.length);
  for (let i = 0; i < length; i++) {
    if (leftPre[i] === undefined) return -1;
    if (rightPre[i] === undefined) return 1;
    if (leftPre[i] === rightPre[i]) continue;

    const leftIsNumber = /^\d+$/.test(leftPre[i]);
    const rightIsNumber = /^\d+$/.test(rightPre[i]);
    if (leftIsNumber && rightIsNumber) {
      return BigInt(leftPre[i]) > BigInt(rightPre[i]) ? 1 : -1;
    }
    // 数字标识符优先级低于字母标识符
    if (leftIsNumber) return -1;
    if (rightIsNumber) return 1;
    return leftPre[i] < rightPre[i] ? -1 : 1;
  }
  return 0;
}

/**
 * 计算下一个版本号。
 * 正式版本的 major/minor/patch 与 npm version 一致；
 * alpha/beta/rc 在同一个 base 内递增，跨渠道时回到 .0。
 * 如果目标渠道比当前预发布渠道更低（例如 rc -> alpha），
 * 则进入下一个 patch 的预发布周期，避免生成比当前更低的版本。
 */
export function nextVersion(current, releaseType) {
  if (!RELEASE_TYPES.includes(releaseType)) {
    throw new Error(
      `未知的版本类型：${releaseType}。可选：${RELEASE_TYPES.join(', ')}`,
    );
  }

  const { major, minor, patch, prerelease } = parseVersion(current);

  if (PRERELEASE_TYPES.includes(releaseType)) {
    const currentChannel = prerelease[0];
    const isConventionalChannel =
      prerelease.length === 0 ||
      (PRERELEASE_TYPES.includes(currentChannel) &&
        (prerelease.length === 1 ||
          (prerelease.length === 2 && /^\d+$/.test(prerelease[1]))));

    if (prerelease.length === 0 || !isConventionalChannel) {
      return `${major}.${minor}.${patch + 1}-${releaseType}.0`;
    }

    if (currentChannel === releaseType) {
      const counter = prerelease.length === 2 ? Number(prerelease[1]) : -1;
      return `${major}.${minor}.${patch}-${releaseType}.${counter + 1}`;
    }

    if (CHANNEL_RANK[releaseType] > CHANNEL_RANK[currentChannel]) {
      return `${major}.${minor}.${patch}-${releaseType}.0`;
    }

    return `${major}.${minor}.${patch + 1}-${releaseType}.0`;
  }

  let nextMajor = major;
  let nextMinor = minor;
  let nextPatch = patch;

  if (releaseType === 'major') {
    // 已经是 x.0.0 的预发布版时，major 只负责转为正式版
    if (minor !== 0 || patch !== 0 || prerelease.length === 0) {
      nextMajor += 1;
    }
    nextMinor = 0;
    nextPatch = 0;
  } else if (releaseType === 'minor') {
    if (patch !== 0 || prerelease.length === 0) {
      nextMinor += 1;
    }
    nextPatch = 0;
  } else if (prerelease.length === 0) {
    nextPatch += 1;
  }

  return `${nextMajor}.${nextMinor}.${nextPatch}`;
}

/** 子包之间如果有依赖关系，先发布被依赖的包 */
export function sortByDependencies(packages) {
  const byName = new Map(packages.map(pkg => [pkg.name, pkg]));
  const status = new Map(); // 1 = 访问中，2 = 已排序
  const ordered = [];

  const visit = pkg => {
    const currentStatus = status.get(pkg.name);
    if (currentStatus === 2 || currentStatus === 1) return;
    status.set(pkg.name, 1);

    const dependencyNames = new Set();
    for (const field of [
      'dependencies',
      'optionalDependencies',
      'peerDependencies',
    ]) {
      for (const dependency of Object.keys(pkg.manifest?.[field] ?? {})) {
        if (byName.has(dependency)) dependencyNames.add(dependency);
      }
    }

    for (const dependency of [...dependencyNames].sort()) {
      visit(byName.get(dependency));
    }

    status.set(pkg.name, 2);
    ordered.push(pkg);
  };

  for (const pkg of packages) visit(pkg);
  return ordered;
}

function normalizeReleaseType(value) {
  const text = String(value).trim();
  return (
    RELEASE_TYPE_ALIASES.get(text.toLowerCase()) ??
    RELEASE_TYPE_ALIASES.get(text) ??
    null
  );
}

function setReleaseType(options, value) {
  const type = normalizeReleaseType(value);
  if (!type) {
    throw new Error(
      `未知的版本类型 "${value}"。可选：${RELEASE_TYPES.join(', ')}`,
    );
  }
  if (options.releaseType) {
    throw new Error(
      `只能指定一个版本类型（已指定 ${options.releaseType}，又传入 ${type}）`,
    );
  }
  options.releaseType = type;
}

function parseArgs(argv) {
  const options = {
    releaseType: null,
    dryRun: false,
    yes: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--yes' || arg === '-y') {
      options.yes = true;
    } else if (arg === '--type' || arg === '-t') {
      const value = argv[++i];
      if (!value) throw new Error(`${arg} 缺少版本类型`);
      setReleaseType(options, value);
    } else if (arg.startsWith('--type=')) {
      setReleaseType(options, arg.slice('--type='.length));
    } else if (arg.startsWith('-')) {
      throw new Error(`未知参数：${arg}`);
    } else {
      setReleaseType(options, arg);
    }
  }

  return options;
}

function printHelp() {
  console.log(`
统一发布 packages 下的子包

用法：
  pnpm pkg:publish                      交互式选择版本类型
  pnpm pkg:publish <type>               指定版本类型，确认后发布
  pnpm pkg:publish <type> --yes         跳过确认（适合 CI）
  pnpm pkg:publish <type> --dry-run     只预览，不修改文件，也不发布

版本类型：
  alpha / beta / rc    预发布版本，发布到同名 dist-tag
  major                大版本
  minor                中版本
  patch                小版本（正式版发布到 latest）
  也支持中文：大版本 / 中版本 / 小版本

交互菜单：
  ↑ / ↓ 移动，空格直接确认当前选项（不需要 Enter）
  版本类型默认高亮 patch 小版本
  发布前会再确认一次，Ctrl+C 取消

说明：
  - 发布范围取自根 package.json 的 packages 字段，private 包会跳过
  - 通过 pnpm pkg:publish 运行会先 git pull --ff-only、pnpm pkg:build，失败则停止
  - 所有子包以当前最高版本为基准，统一升级到同一版本
  - 发布前自动检查 npm 登录状态，未登录时会执行 npm login
  - 发布成功后自动 git add .、pnpm commit，并 git push
`);
}

async function readJsonFile(filePath) {
  const raw = await fs.readFile(filePath, 'utf8');
  try {
    return { raw, data: JSON.parse(raw) };
  } catch (error) {
    throw new Error(`解析 JSON 失败：${filePath}\n${error.message}`);
  }
}

async function loadPackages(rootDir) {
  const rootPackagePath = path.join(rootDir, 'package.json');
  const rootFile = await readJsonFile(rootPackagePath);
  const rootPackage = rootFile.data;

  const configured =
    Array.isArray(rootPackage.packages) && rootPackage.packages.length > 0
      ? rootPackage.packages
      : Array.isArray(rootPackage.pkgFolderName)
        ? rootPackage.pkgFolderName.map(name => `packages/${name}`)
        : [];

  if (configured.length === 0) {
    throw new Error(
      '根 package.json 没有配置 packages（或 pkgFolderName），无法确定要发布哪些子包。',
    );
  }

  const packages = [];
  const skipped = [];
  const seenDirs = new Set();
  const seenNames = new Map();
  const packagesRoot = path.join(rootDir, 'packages');

  for (const entry of configured) {
    if (typeof entry !== 'string' || !entry.trim()) {
      throw new Error(`根 package.json 的 packages 配置无效：${entry}`);
    }

    const relativeEntry =
      entry.includes('/') || entry.includes('\\')
        ? entry
        : path.join('packages', entry);
    const packageDir = path.resolve(rootDir, relativeEntry);
    const relativeDir = path.relative(rootDir, packageDir);

    if (
      relativeDir === '..' ||
      relativeDir.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativeDir) ||
      (packageDir !== packagesRoot &&
        !packageDir.startsWith(`${packagesRoot}${path.sep}`))
    ) {
      throw new Error(`子包必须位于 packages 目录下：${entry}`);
    }

    if (seenDirs.has(packageDir)) continue;
    seenDirs.add(packageDir);

    const manifestPath = path.join(packageDir, 'package.json');
    let manifestFile;
    try {
      manifestFile = await readJsonFile(manifestPath);
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new Error(
          `packages 中配置的子包不存在：${entry}（找不到 package.json）`,
        );
      }
      throw error;
    }

    const { raw, data: manifest } = manifestFile;
    if (typeof manifest.name !== 'string' || !manifest.name) {
      throw new Error(`${entry} 的 package.json 缺少有效的 name`);
    }

    if (manifest.private === true) {
      skipped.push({ name: manifest.name, relativeDir });
      continue;
    }

    if (typeof manifest.version !== 'string') {
      throw new Error(`${manifest.name} 的 package.json 缺少 version`);
    }
    parseVersion(manifest.version);

    if (seenNames.has(manifest.name)) {
      throw new Error(
        `子包名称重复：${manifest.name}（${seenNames.get(manifest.name)} 和 ${entry}）`,
      );
    }
    seenNames.set(manifest.name, entry);

    packages.push({
      name: manifest.name,
      version: manifest.version,
      dir: packageDir,
      relativeDir,
      manifestPath,
      manifest,
      raw,
    });
  }

  return { packages, skipped };
}

const displayPath = pkg => pkg.relativeDir.split(path.sep).join('/');
const getAccess = pkg =>
  pkg.manifest.publishConfig?.access === 'restricted' ? 'restricted' : 'public';
const getDistTag = releaseType =>
  PRERELEASE_TYPES.includes(releaseType) ? releaseType : 'latest';

function printPackageWidths(packages) {
  return {
    name: Math.max(...packages.map(pkg => pkg.name.length)),
    version: Math.max(...packages.map(pkg => pkg.version.length)),
  };
}

const SPACE_SELECT_THEME = {
  icon: { cursor: '➜' },
  style: {
    disabled: text => `- ${text}`,
  },
};
const CURSOR_HIDE = '\u001B[?25l';

const isSelectable = item => !Separator.isSeparator(item) && !item.disabled;

function normalizeChoices(choices) {
  return choices.map(choice => {
    if (Separator.isSeparator(choice)) return choice;
    if (typeof choice === 'string') {
      return {
        value: choice,
        name: choice,
        short: choice,
        disabled: false,
      };
    }
    const name = choice.name ?? String(choice.value);
    return {
      value: choice.value,
      name,
      short: choice.short ?? name,
      disabled: choice.disabled ?? false,
    };
  });
}

/**
 * 基于 @inquirer/core 的单选菜单。
 * 交互参考 Inquirer 官方的 select 组件，但把确认键改成空格：
 * ↑↓ 移动高亮，空格直接提交当前项，Enter 仅作为兼容键保留。
 * @see https://github.com/SBoudrias/Inquirer.js/tree/main/packages/select
 */
const spaceSelect = createPrompt((config, done) => {
  const { message, choices, pageSize = 7, loop = true } = config;
  const theme = makeTheme(SPACE_SELECT_THEME, config.theme);
  const items = useMemo(() => normalizeChoices(choices), [choices]);
  const first = items.findIndex(isSelectable);
  const last = items.findLastIndex(isSelectable);
  const defaultIndex = items.findIndex(
    item => isSelectable(item) && item.value === config.default,
  );

  if (first === -1) {
    throw new ValidationError('[spaceSelect] 没有可选择的选项');
  }

  const [active, setActive] = useState(
    defaultIndex === -1 ? first : defaultIndex,
  );
  const [status, setStatus] = useState('idle');
  const prefix = usePrefix({ status, theme });

  useKeypress((key, rl) => {
    if (status !== 'idle') return;

    if (isUpKey(key) || isDownKey(key)) {
      rl.clearLine(0);
      const isUp = isUpKey(key);
      if (!loop && ((isUp && active === first) || (!isUp && active === last))) {
        return;
      }

      const offset = isUp ? -1 : 1;
      let next = active;
      do {
        next = (next + offset + items.length) % items.length;
      } while (!isSelectable(items[next]));
      setActive(next);
    } else if (isSpaceKey(key) || isEnterKey(key)) {
      setStatus('done');
      done(items[active].value);
    }
  });

  const selected = items[active];
  const pageStart = Math.max(
    0,
    Math.min(active - Math.floor(pageSize / 2), items.length - pageSize),
  );
  const page = items
    .slice(pageStart, pageStart + pageSize)
    .map((item, index) => {
      const isActive = pageStart + index === active;
      if (Separator.isSeparator(item)) return ` ${item.separator}`;
      if (item.disabled) {
        return theme.style.disabled(`- ${item.name} ${item.disabled}`);
      }
      const cursor = isActive ? theme.icon.cursor : ' ';
      const text = `${cursor} ${item.name}`;
      return isActive ? theme.style.highlight(text) : text;
    })
    .join('\n');

  if (status === 'done') {
    return [
      prefix,
      theme.style.message(message, status),
      theme.style.answer(selected.short),
    ]
      .filter(Boolean)
      .join(' ');
  }

  const instructions = config.instructions ?? '↑↓ 移动 • 空格确认';
  return [
    [prefix, theme.style.message(message, status)].filter(Boolean).join(' '),
    page,
    '',
    theme.style.help(instructions),
  ]
    .join('\n')
    .trimEnd()
    .concat(CURSOR_HIDE);
});

async function selectReleaseType(baseline) {
  if (!process.stdin.isTTY) {
    throw new Error(
      '当前不是交互式终端，请通过参数指定版本类型，例如：pnpm pkg:publish patch',
    );
  }

  return spaceSelect({
    message: `请选择要升级的版本类型（当前最高版本 ${baseline}）`,
    instructions: '↑↓ 移动 • 空格确认（版本类型为单选）',
    choices: RELEASE_MENU.map(item => {
      const target = nextVersion(baseline, item.type);
      return {
        name: `${item.type.padEnd(6)} ${item.label}  ${baseline} → ${target}`,
        value: item.type,
        short: item.type,
      };
    }),
    pageSize: RELEASE_MENU.length,
    loop: true,
    default: 'alpha',
  });
}

async function confirmPublish() {
  return spaceSelect({
    message: '确认写入版本号并发布到 npm？',
    instructions: '↑↓ 移动 • 空格确认 • Ctrl+C 取消',
    choices: [
      { name: '确认发布', value: true, short: '确认发布' },
      { name: '取消', value: false, short: '取消' },
    ],
    pageSize: 2,
    loop: true,
  });
}

async function writeVersions(packages, targetVersion) {
  try {
    for (const pkg of packages) {
      const nextManifest = { ...pkg.manifest, version: targetVersion };
      const content = `${JSON.stringify(nextManifest, null, 2)}\n`;
      if (content === pkg.raw) continue;
      await fs.writeFile(pkg.manifestPath, content, 'utf8');
    }
  } catch (error) {
    // 还没开始发布，写入失败时把已经改过的 package.json 恢复原样
    await restoreVersions(packages);
    throw new Error(
      `写入 package.json 失败，已尝试恢复原版本：${error.message}`,
    );
  }
}

async function restoreVersions(packages) {
  const failed = [];
  for (const pkg of packages) {
    try {
      await fs.writeFile(pkg.manifestPath, pkg.raw, 'utf8');
    } catch (error) {
      failed.push({ pkg, error });
    }
  }
  return failed;
}

function getPnpmInvocation() {
  // 通过 pnpm 脚本运行时，npm_execpath 指向 pnpm 自身，用它避免 PATH 找不到 pnpm
  const execPath = process.env.npm_execpath;
  if (execPath && /pnpm/i.test(execPath)) {
    return { command: process.execPath, args: [execPath], shell: false };
  }
  if (process.platform === 'win32') {
    return { command: 'pnpm.cmd', args: [], shell: true };
  }
  return { command: 'pnpm', args: [], shell: false };
}

function getNpmInvocation() {
  if (process.platform === 'win32') {
    return { command: 'npm.cmd', shell: true };
  }
  return { command: 'npm', shell: false };
}

function runNpm(args, { stdio = 'inherit' } = {}) {
  const invocation = getNpmInvocation();

  return new Promise((resolve, reject) => {
    const child = spawn(invocation.command, args, {
      cwd: ROOT_DIR,
      stdio,
      shell: invocation.shell,
      env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? '1' },
    });
    let stdout = '';
    let stderr = '';

    if (stdio === 'pipe') {
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', chunk => {
        stdout += chunk;
      });
      child.stderr.on('data', chunk => {
        stderr += chunk;
      });
    }

    child.once('error', reject);
    child.once('close', (code, signal) => {
      resolve({ code, signal, stdout, stderr });
    });
  });
}

async function ensureNpmLogin() {
  let whoami;
  try {
    whoami = await runNpm(['whoami'], { stdio: 'pipe' });
  } catch (error) {
    throw new Error(`无法执行 npm whoami：${error.message}`);
  }

  if (whoami.code === 0) {
    const username = whoami.stdout.trim();
    console.log(`✅ npm 已登录${username ? `：${username}` : ''}`);
    return;
  }

  if (!process.stdin.isTTY) {
    throw new Error(
      '未检测到 npm 登录，且当前不是交互式终端，无法执行 npm login。请先手动登录或配置 NPM_TOKEN。',
    );
  }

  console.log('\n🔐 未检测到 npm 登录，正在执行 npm login...');
  let login;
  try {
    login = await runNpm(['login']);
  } catch (error) {
    throw new Error(`无法执行 npm login：${error.message}`);
  }

  if (login.code !== 0) {
    throw new Error(
      login.signal
        ? `npm login 被信号 ${login.signal} 中断`
        : `npm login 失败（退出码 ${login.code}）`,
    );
  }

  const verified = await runNpm(['whoami'], { stdio: 'pipe' });
  if (verified.code !== 0) {
    const detail = verified.stderr.trim().split(/\r?\n/).filter(Boolean).at(-1);
    throw new Error(`npm login 后仍未登录成功${detail ? `：${detail}` : ''}`);
  }

  const username = verified.stdout.trim();
  console.log(`✅ npm 登录成功${username ? `：${username}` : ''}`);
}

function runCommand(command, args, { cwd = ROOT_DIR, shell = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: 'inherit',
      shell,
      env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? '1' },
    });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        new Error(
          signal
            ? `${command} ${args.join(' ')} 被信号 ${signal} 中断`
            : `${command} ${args.join(' ')} 失败（退出码 ${code}）`,
        ),
      );
    });
  });
}

async function commitAndPush(targetVersion) {
  const message = `chore(release): 发布 ${targetVersion} 版本`;
  console.log(`\n📝 自动提交并推送发布结果：${message}`);
  await runCommand('git', ['add', '.']);

  const invocation = getPnpmInvocation();
  await runCommand(
    invocation.command,
    [...invocation.args, 'commit', '-m', message],
    { shell: invocation.shell },
  );
  await runCommand('git', ['push']);
  console.log('✅ 已自动提交并推送到远程仓库。');
}

function runPnpmPublish(packageDir, { access, tag }) {
  const invocation = getPnpmInvocation();
  const args = [
    ...invocation.args,
    'publish',
    '--no-git-checks',
    '--access',
    access,
    '--tag',
    tag,
  ];

  return new Promise((resolve, reject) => {
    const child = spawn(invocation.command, args, {
      cwd: packageDir,
      stdio: 'inherit',
      shell: invocation.shell,
      env: { ...process.env, FORCE_COLOR: process.env.FORCE_COLOR ?? '1' },
    });
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        new Error(
          signal
            ? `pnpm publish 被信号 ${signal} 中断`
            : `pnpm publish 退出码 ${code}`,
        ),
      );
    });
  });
}

async function publishPackages(packages, targetVersion, { tag }) {
  const ordered = sortByDependencies(packages);
  const published = [];

  for (let index = 0; index < ordered.length; index++) {
    const pkg = ordered[index];
    const access = getAccess(pkg);
    console.log(
      `\n📤 发布 ${pkg.name}@${targetVersion}（dist-tag: ${tag}，access: ${access}）`,
    );
    try {
      await runPnpmPublish(pkg.dir, { access, tag });
      published.push(pkg);
      console.log(`✅ ${pkg.name}@${targetVersion} 发布成功`);
    } catch (error) {
      console.error(
        `❌ ${pkg.name}@${targetVersion} 发布失败：${error.message}`,
      );
      return {
        published,
        failed: { pkg, error },
        notPublished: ordered.slice(index + 1),
      };
    }
  }

  return { published, failed: null, notPublished: [] };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const { packages, skipped } = await loadPackages(ROOT_DIR);
  if (packages.length === 0) {
    throw new Error('packages 中没有可发布的子包（可能全部是 private）。');
  }

  console.log('📦 packages 发布列表（来自根 package.json 的 packages）：');
  const widths = printPackageWidths(packages);
  for (const pkg of packages) {
    console.log(
      `  - ${pkg.name.padEnd(widths.name)}  ${pkg.version.padEnd(widths.version)}  ${displayPath(pkg)}`,
    );
  }
  for (const pkg of skipped) {
    console.log(`ℹ️  跳过 private 包：${pkg.name}（${displayPath(pkg)}）`);
  }

  const versions = packages.map(pkg => pkg.version);
  const baseline = [...versions].sort(compareVersions).at(-1);
  if (new Set(versions).size > 1) {
    console.log(
      `\n⚠️  当前子包版本不一致，本次以最高版本 ${baseline} 为基准，所有子包会统一升级到同一个版本。`,
    );
  }

  const releaseType =
    args.releaseType ?? (await selectReleaseType(baseline)) ?? null;
  if (!releaseType) {
    console.log('已取消，未修改任何文件。');
    return;
  }

  const targetVersion = nextVersion(baseline, releaseType);
  if (compareVersions(targetVersion, baseline) <= 0) {
    throw new Error(
      `计算出的目标版本 ${targetVersion} 不高于当前最高版本 ${baseline}，已终止。`,
    );
  }
  const tag = getDistTag(releaseType);

  console.log(
    `\n即将发布（版本类型：${releaseType}，目标版本：${targetVersion}，dist-tag：${tag}）：`,
  );
  const targetWidth = Math.max(targetVersion.length, widths.version);
  for (const pkg of packages) {
    console.log(
      `  ${pkg.name.padEnd(widths.name)}  ${pkg.version.padEnd(widths.version)} → ${targetVersion.padEnd(targetWidth)}  [${getAccess(pkg)}]`,
    );
  }

  if (args.dryRun) {
    console.log('\n🧪 dry-run：不会修改 package.json，也不会执行发布。');
    return;
  }

  if (!args.yes) {
    if (!process.stdin.isTTY) {
      throw new Error('当前不是交互式终端，请加 --yes 跳过确认');
    }
    const confirmed = await confirmPublish();
    if (!confirmed) {
      console.log('已取消，未修改任何文件。');
      return;
    }
  }

  await ensureNpmLogin();

  await writeVersions(packages, targetVersion);
  console.log(
    `\n✅ 已把 ${packages.length} 个子包的版本号统一写为 ${targetVersion}`,
  );

  const { published, failed, notPublished } = await publishPackages(
    packages,
    targetVersion,
    { tag },
  );

  if (failed) {
    console.error(`\n⚠️  发布失败，已停止继续发布后续子包。`);
    if (published.length > 0) {
      console.error(
        `已成功发布：${published.map(pkg => `${pkg.name}@${targetVersion}`).join('、')}`,
      );
    }
    if (notPublished.length > 0) {
      console.error(
        `未继续发布：${notPublished.map(pkg => pkg.name).join('、')}`,
      );
    }

    const restoreFailed = await restoreVersions(packages);
    if (restoreFailed.length === 0) {
      console.error(
        '\n↩️  已将本次修改的所有 package.json 恢复到发布前的版本号。',
      );
    } else {
      console.error('\n⚠️  以下 package.json 恢复失败，请手动检查：');
      for (const { pkg, error } of restoreFailed) {
        console.error(`  ${displayPath(pkg)}：${error.message}`);
      }
    }

    if (published.length === 0) {
      console.error('没有子包发布成功，修复问题后可以直接重新运行发布脚本。');
    } else {
      console.error(
        '注意：已经发布成功的包无法通过本地回滚撤销，它们仍存在于 npm registry。',
      );
      console.error(
        '重新运行发布脚本前，请先确认这些已发布版本如何处理，避免重复发布。',
      );
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `\n🎉 全部发布完成：${published.length} 个子包已发布为 ${targetVersion}（dist-tag：${tag}）。`,
  );

  try {
    await commitAndPush(targetVersion);
  } catch (error) {
    console.error('\n❌ 自动commit 失败 需要手动检查 提交');
    console.error(`失败原因：${error.message}`);
    process.exitCode = 1;
    return;
  }

  console.log('🎉 发布、自动提交和推送全部完成。');
}

const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    // 通过软链接路径执行时，argv 和 import.meta.url 的路径可能不同
    return (
      realpathSync(path.resolve(process.argv[1])) ===
      realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
})();

if (isMain) {
  main().catch(error => {
    if (error?.name === 'ExitPromptError') {
      console.log('\n已取消，未修改任何文件。');
      return;
    }
    console.error(`\n❌ ${error.message}`);
    process.exitCode = 1;
  });
}
