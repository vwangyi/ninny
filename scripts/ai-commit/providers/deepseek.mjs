const REQUEST_TIMEOUT_MS = 30_000;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

function getErrorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function parseResponseBody(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function getApiErrorDetail(payload, text) {
  return (
    payload?.error?.message ?? payload?.message ?? text.slice(0, 500).trim()
  );
}

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function request(messages, config, apiKey) {
  const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.2,
        max_tokens: 200,
        thinking: { type: 'disabled' },
        response_format: { type: 'json_object' },
        stream: false,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    const networkError = new Error(
      `DeepSeek API 网络请求失败：${getErrorMessage(error)}`,
    );
    networkError.retryable = true;
    throw networkError;
  }

  const text = await response.text();
  const payload = parseResponseBody(text);

  if (!response.ok) {
    const detail = getApiErrorDetail(payload, text);
    const apiError = new Error(
      `DeepSeek API 请求失败（HTTP ${response.status}）${detail ? `：${detail}` : ''}`,
    );
    apiError.retryable = RETRYABLE_STATUS.has(response.status);
    throw apiError;
  }

  if (payload?.error) {
    throw new Error(
      `DeepSeek API 返回错误：${getApiErrorDetail(payload, text)}`,
    );
  }

  const choice = payload?.choices?.[0];
  const content = choice?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    const finishReason = choice?.finish_reason;
    throw new Error(
      `DeepSeek 没有返回有效的 commit message${finishReason ? `（finish_reason: ${finishReason}）` : ''}`,
    );
  }
  return content;
}

export default {
  name: 'deepseek',

  async generate({ messages, config }) {
    const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
    if (!apiKey) {
      throw new Error('缺少 DEEPSEEK_API_KEY，请在项目根目录的 .env 中配置。');
    }

    let lastError;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        return await request(messages, config, apiKey);
      } catch (error) {
        lastError = error;
        if (attempt === 1 && error.retryable) {
          console.warn('⚠️ DeepSeek 请求失败，正在重试一次...');
          await delay(1000);
          continue;
        }
        throw error;
      }
    }
    throw lastError;
  },
};
