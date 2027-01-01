/** @type {import('cz-git').UserConfig} */
const commitTypes = [
  { name: '✨ 01. 新增功能: feat', value: 'feat' },
  { name: '🐛 02. 修复缺陷: fix', value: 'fix' },
  { name: '📚 03. 更新文档: docs', value: 'docs' },
  { name: '📦 04. 代码重构: refactor', value: 'refactor' },
  { name: '🚀 05. 性能优化: perf', value: 'perf' },
  { name: '🧪 06. 添加测试: test', value: 'test' },
  { name: '🔧 07. 杂活任务: chore', value: 'chore' },
  { name: '⏪ 08. 代码回滚: revert', value: 'revert' },
  { name: '🎨 09. 样式调整: style', value: 'style' },
  { name: '🏗️ 10. 构建系统: build', value: 'build' },
  { name: '⚙️ 11. 持续集成: ci', value: 'ci' },
  { name: '🚧 12. 开发中: wip', value: 'wip' },
  { name: '🔄 13. 工作流调整: workflow', value: 'workflow' },
  { name: '🏷️ 14. 类型定义: types', value: 'types' },
  { name: '🔖 15. 版本发布: release', value: 'release' },
];

export default {
  extends: ['@commitlint/config-conventional'],
  prompt: {
    types: commitTypes,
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
    'scope-case': [2, 'always', 'lower-case'],
    'type-enum': [2, 'always', commitTypes.map(item => item.value)],
  },
};
