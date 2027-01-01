import {
  Separator,
  ValidationError,
  createPrompt,
  isDownKey,
  isEnterKey,
  isSpaceKey,
  isUpKey,
  makeTheme,
  useKeypress,
  useMemo,
  usePrefix,
  useState,
} from '@inquirer/core';

const BRANCH_CLEAN_THEME = {
  icon: { cursor: '➜' },
  style: {
    disabled: text => `- ${text}`,
  },
};
const CURSOR_HIDE = '\u001B[?25l';
const DEFAULT_INSTRUCTIONS = '↑↓ 移动 • 空格选择 • Enter 提交';

const isSelectable = item =>
  item && !Separator.isSeparator(item) && !item.disabled;

function normalizeChoices(choices) {
  return choices.map(choice => {
    if (Separator.isSeparator(choice)) return choice;
    if (typeof choice === 'string') {
      return {
        value: choice,
        name: choice,
        short: choice,
        checked: false,
        disabled: false,
      };
    }
    const value = 'value' in choice ? choice.value : choice.name;
    const name = choice.name ?? String(value);
    return {
      ...choice,
      value,
      name,
      short: choice.short ?? name,
      checked: choice.checked ?? false,
      disabled: choice.disabled ?? false,
    };
  });
}

function renderPage(items, active, pageSize, renderItem) {
  const pageStart = Math.max(
    0,
    Math.min(active - Math.floor(pageSize / 2), items.length - pageSize),
  );
  return items
    .slice(pageStart, pageStart + pageSize)
    .map((item, index) => renderItem(item, pageStart + index === active))
    .join('\n');
}

const multiSelect = createPrompt((config, done) => {
  const { message, choices, pageSize = 12 } = config;
  const theme = makeTheme(BRANCH_CLEAN_THEME, config.theme);
  const [items, setItems] = useState(normalizeChoices(choices));
  const first = items.findIndex(isSelectable);
  const last = items.findLastIndex(isSelectable);
  if (first === -1) {
    throw new ValidationError('[branch-clean] 没有可选择的选项');
  }

  const [active, setActive] = useState(first);
  const [status, setStatus] = useState('idle');
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const prefix = usePrefix({ status, theme });

  useKeypress((key, rl) => {
    if (status !== 'idle') return;

    if (pendingConfirm !== null) {
      const keyName = key.name?.toLowerCase();
      if (keyName === 'y') {
        setItems(
          items.map((item, index) =>
            index === pendingConfirm ? { ...item, checked: true } : item,
          ),
        );
        setPendingConfirm(null);
      } else if (keyName === 'n' || isEnterKey(key) || keyName === 'escape') {
        setPendingConfirm(null);
      }
      return;
    }

    if (isUpKey(key) || isDownKey(key)) {
      rl.clearLine(0);
      const isUp = isUpKey(key);
      if (
        !config.loop &&
        ((isUp && active === first) || (!isUp && active === last))
      ) {
        return;
      }
      const offset = isUp ? -1 : 1;
      let next = active;
      do {
        next = (next + offset + items.length) % items.length;
      } while (!isSelectable(items[next]));
      setActive(next);
    } else if (isSpaceKey(key)) {
      const item = items[active];
      if (!isSelectable(item)) return;
      if (item.kind === 'suspected' && !item.checked) {
        // 疑似分支不能一次空格直接选中，先要求人工确认已合并。
        setPendingConfirm(active);
        return;
      }
      setItems(
        items.map((entry, index) =>
          index === active ? { ...entry, checked: !entry.checked } : entry,
        ),
      );
    } else if (isEnterKey(key)) {
      const selected = items.filter(item => isSelectable(item) && item.checked);
      setStatus('done');
      done(selected.map(item => item.value));
    }
  });

  if (status === 'done') {
    const selectedCount = items.filter(
      item => isSelectable(item) && item.checked,
    ).length;
    return [
      prefix,
      theme.style.message(message, status),
      `已选择 ${selectedCount} 个分支`,
    ]
      .filter(Boolean)
      .join(' ');
  }

  const page = renderPage(items, active, pageSize, (item, isActive) => {
    const cursor = isActive ? theme.icon.cursor : ' ';
    if (Separator.isSeparator(item)) {
      return theme.style.help(` ${item.separator}`);
    }
    if (item.disabled) {
      return theme.style.disabled(`- ${item.name}`);
    }
    const checkbox = item.checked ? '◉' : '◯';
    let text = `${cursor} ${checkbox} ${item.name}`;
    if (item.hint) text += `  ${item.hint}`;
    if (item.kind === 'suspected') {
      text += `  ⚠️ ${item.reason}`;
    }
    return isActive ? theme.style.highlight(text) : text;
  });

  const pendingItem = pendingConfirm === null ? null : items[pendingConfirm];
  const footer =
    pendingItem && !Separator.isSeparator(pendingItem)
      ? [
          `⚠️ ${pendingItem.name}：${pendingItem.reason}`,
          '确认你已人工核对该分支已经合并吗？按 y 确认，按 n / Enter 取消',
        ].join('\n')
      : theme.style.help(config.instructions ?? DEFAULT_INSTRUCTIONS);

  return [
    [prefix, theme.style.message(message, status)].filter(Boolean).join(' '),
    page,
    '',
    footer,
  ]
    .join('\n')
    .trimEnd()
    .concat(CURSOR_HIDE);
});

const spaceSelect = createPrompt((config, done) => {
  const { message, choices, pageSize = 7, loop = true } = config;
  const theme = makeTheme(BRANCH_CLEAN_THEME, config.theme);
  const items = useMemo(() => normalizeChoices(choices), [choices]);
  const first = items.findIndex(isSelectable);
  const last = items.findLastIndex(isSelectable);
  if (first === -1) {
    throw new ValidationError('[branch-clean] 没有可选择的选项');
  }

  const defaultIndex = items.findIndex(
    item => isSelectable(item) && item.value === config.default,
  );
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
  if (status === 'done') {
    return [
      prefix,
      theme.style.message(message, status),
      theme.style.answer(selected.short),
    ]
      .filter(Boolean)
      .join(' ');
  }

  const page = renderPage(items, active, pageSize, (item, isActive) => {
    const cursor = isActive ? theme.icon.cursor : ' ';
    if (Separator.isSeparator(item)) {
      return theme.style.help(` ${item.separator}`);
    }
    if (item.disabled) {
      return theme.style.disabled(`- ${item.name}`);
    }
    const text = `${cursor} ${item.name}`;
    return isActive ? theme.style.highlight(text) : text;
  });

  return [
    [prefix, theme.style.message(message, status)].filter(Boolean).join(' '),
    page,
    '',
    theme.style.help(config.instructions ?? '↑↓ 移动 • 空格确认'),
  ]
    .join('\n')
    .trimEnd()
    .concat(CURSOR_HIDE);
});

export { multiSelect, spaceSelect };
