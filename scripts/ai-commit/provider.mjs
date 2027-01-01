import deepseek from './providers/deepseek.mjs';

const providers = new Map([['deepseek', deepseek]]);

export function getProvider(name) {
  const provider = providers.get(String(name).trim().toLowerCase());
  if (!provider) {
    throw new Error(
      `不支持的 AI commit provider：${name}。目前支持：${[...providers.keys()].join('、')}`,
    );
  }
  return provider;
}
