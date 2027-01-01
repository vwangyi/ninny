export function buildPromptMessages(context, config) {
  const truncated = context.diff.length > config.maxDiffChars;
  const diffText = truncated
    ? context.diff.slice(0, config.maxDiffChars)
    : context.diff;
  const filesText = context.files
    .map(file => `${file.status}\t${file.path}`)
    .join('\n');
  const recentText =
    context.recentMessages.length > 0
      ? context.recentMessages.join('\n')
      : '（无历史提交）';
  const scopeText =
    config.configuredScopes.length > 0
      ? config.configuredScopes.join('、')
      : '（当前没有配置）';

  const system = [
    '你是一个专业的 Git commit message 生成器。',
    '只输出一个 JSON 对象，不要输出 Markdown 代码块、解释或任何多余文字。',
    'JSON 结构必须是：{"type":"<type>","scope":"<scope>" 或 null,"subject":"<中文描述>"}',
    '',
    '严格遵守以下规则：',
    `1. type 必须从以下列表中选择：${config.allowedTypes.join('、')}。`,
    `2. scope 可以省略（返回 null）。优先从项目当前配置的 scope 中选择：${scopeText}。`,
    '   如果现有 scope 都不合适，可以根据社区规范创建一个语义明确的新 scope，但必须是英文小写短词，只允许字母、数字和连字符，且必须以字母开头，例如 auth、release、config。',
    '   禁止中文、大写、空格、下划线，以及 misc、other、general 这类无意义 scope。拿不准时直接省略 scope。',
    '3. subject 必须是简体中文，简洁准确，使用祈使或动词开头，描述本次实际改动；不要加结尾句号，不要换行。',
    '4. 只生成一行标题，不生成 body、footer 或 breaking change。',
    '5. 最终 message 必须符合 Conventional Commits：type(scope): subject；scope 为空时为 type: subject。',
    '6. 只总结 staged diff 中出现的改动，不要臆造未出现的内容。',
  ].join('\n');

  const user = [
    `输出语言：${config.language}`,
    '最近提交标题（仅用于参考风格）：',
    recentText,
    '',
    '本次暂存的文件：',
    filesText,
    '',
    '变更统计：',
    context.stat,
    '',
    truncated
      ? `Staged diff（仅保留前 ${config.maxDiffChars} 个字符，已截断）：`
      : 'Staged diff：',
    diffText || '（没有可用的文本 diff，请根据文件列表和统计生成）',
  ].join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}
