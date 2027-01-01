/** @type {import('cz-git').UserConfig} */
export default {
  extends: ['@commitlint/config-conventional'],
  prompt: {
    types: [
      { name: '✨ 01. 新增功能: feat', value: 'feat' },
      { name: '🐛 02. 修复缺陷: fix', value: 'fix' },
      { name: '📚 03. 更新文档: docs', value: 'docs' },
      { name: '📦 04. 代码重构: refactor', value: 'refactor' },
      { name: '🚀 05. 性能优化: perf', value: 'perf' },
      { name: '🧪 06. 添加测试: test', value: 'test' },
      { name: '🔧 07. 杂活任务: chore', value: 'chore' },
      { name: '⏪ 08. 代码回滚: revert', value: 'revert' },
      { name: '🎨 09. 样式调整: style', value: 'style' },
    ],
    scopes: ['', 'api', 'cli', 'utils', 'docs'],
    allowCustomScopes: true,
    skipQuestions: ['body', 'footerPrefix', 'footer', 'breaking'], // 跳过“详细描述”和“底部信息”
    messages: {
      type: '📌 请选择提交类型:',
      scope: '🎯 请选择影响范围 (可选):',
      subject: '📝 请简要描述更改:',
      body: '🔍 详细描述 (可选):',
      footer: '🔗 关联的 ISSUE 或 BREAKING CHANGE (可选):',
      confirmCommit: '✅ 确认提交?',
    },
  },
  rules: {
    // @see: https://commitlint.js.org/#/reference-rules
    'body-leading-blank': [2, 'always'],
    'footer-leading-blank': [1, 'always'],
    'header-max-length': [2, 'always', 800],
    'subject-empty': [2, 'never'],
    'type-empty': [2, 'never'],
    'subject-case': [0],
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'docs',
        'style',
        'refactor',
        'perf',
        'test',
        'build',
        'ci',
        'chore',
        'revert',
        'wip',
        'workflow',
        'types',
        'release',
      ],
    ],
  },
};
