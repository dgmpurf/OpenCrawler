import { coerceSkeleton, parseStringOrJson } from './universal-parser.mjs';

const DEFAULT_DEEPSEEK_BASE_URL = (process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com/v1/chat/completions').replace(
  /\/$/,
  '',
);
const DEFAULT_DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? 'deepseek-chat';
const DEFAULT_DEEPSEEK_API_KEY = process.env.DEEPSEEK_API_KEY ?? '';

export async function inferSkeletonByDeepSeek(url, sampleText, options = {}) {
  const apiKey = options.apiKey ?? DEFAULT_DEEPSEEK_API_KEY;
  if (!apiKey) {
    return null;
  }

  const apiUrl = (options.apiUrl || DEFAULT_DEEPSEEK_BASE_URL).replace(/\/$/, '');
  const model = options.model || DEFAULT_DEEPSEEK_MODEL;

  const body = {
    model,
    temperature: 0.1,
    max_tokens: 1200,
    messages: [
      {
        role: 'system',
        content:
          'You are a web extractor assistant. Return only strict JSON without markdown. Keys: titlePatterns, contentPatterns, authorPatterns, publishedPatterns, score. Patterns are JavaScript regular expressions that capture target fields from page HTML (group 1 should be captured content).',
      },
      {
        role: 'user',
        content: `Analyze this HTML and return extractor regexes for this page:
URL: ${url}
HTML sample (trimmed):
${sampleText}`,
      },
    ],
  };

  const response = await fetch(apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`DeepSeek API error: ${response.status} ${response.statusText}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }

  const content =
    (parsed?.choices?.[0]?.message?.content && typeof parsed.choices[0].message.content === 'string'
      ? parsed.choices[0].message.content
      : '') ||
    (typeof parsed?.content === 'string' ? parsed.content : '');
  const candidate = parseStringOrJson(content);
  return coerceSkeleton(candidate);
}

