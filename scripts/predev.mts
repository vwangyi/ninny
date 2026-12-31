const ua = process.env.npm_config_user_agent || '';

console.log('hha ts ');
if (!ua.startsWith('pnpm')) {
  console.error('错误：请使用 pnpm dev');
  process.exit(1);
}
