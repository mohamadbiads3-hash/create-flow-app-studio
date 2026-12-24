import { DEFAULT_OLLAMA_URL } from './model-settings';

export const LOCAL_LIMITS = {
  discoveryMs: 5_000,
  generationMs: 120_000,
  maxSteps: 12,
  maxRepairAttempts: 4,
  maxSearches: 2,
  maxOutputTokens: 2_048,
  contextTokens: 16_384,
  maxToolResultChars: 12_000,
} as const;

export type OllamaModel = {
  name: string;
  size: number;
  modifiedAt: string;
  parameterSize: string;
};

export type OllamaToolCall = {
  id?: string;
  function: { name: string; arguments: Record<string, unknown> };
};

export type OllamaMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  tool_calls?: OllamaToolCall[];
};

export type OllamaToolDefinition = {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export function normalizeOllamaUrl(input: string) {
  const value = input.trim() || DEFAULT_OLLAMA_URL;
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('Use a plain HTTP or HTTPS Ollama address without credentials.');
  }
  const host = url.hostname.toLowerCase();
  const loopback = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(host);
  // Bridge: an HTTPS tunnel (e.g. ngrok, Cloudflare Tunnel) to the user's own computer lets a phone or another device reach Ollama.
  if (!loopback && url.protocol !== 'https:') {
    throw new Error('Plain HTTP only connects to this device (localhost). To reach Ollama on another computer or from a phone, use an HTTPS bridge address (tunnel).');
  }
  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`;
}

async function boundedFetch(url: string, init: RequestInit, timeoutMs: number, parentSignal?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort(parentSignal?.reason);
  if (parentSignal?.aborted) abort();
  parentSignal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(new Error(`Ollama exceeded the ${Math.round(timeoutMs / 1000)} second time limit.`)), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (parentSignal?.aborted) throw error;
    if (controller.signal.aborted) throw new Error(`Ollama did not answer within ${Math.round(timeoutMs / 1000)} seconds. The request was stopped safely.`);
    throw new Error(`Could not reach Ollama at ${url.split('/api/')[0]}. Start Ollama with OLLAMA_ORIGINS="*" so this site may connect (see the setup steps), or use an HTTPS bridge address when you are on a phone.`);
  } finally {
    clearTimeout(timer);
    parentSignal?.removeEventListener('abort', abort);
  }
}

export async function discoverOllamaModels(endpoint: string, signal?: AbortSignal): Promise<OllamaModel[]> {
  const base = normalizeOllamaUrl(endpoint);
  const response = await boundedFetch(`${base}/api/tags`, { headers: { accept: 'application/json' }, cache: 'no-store' }, LOCAL_LIMITS.discoveryMs, signal);
  if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status}; check that its local API is enabled.`);
  const body = await response.json() as { models?: { name?: unknown; size?: unknown; modified_at?: unknown; details?: { parameter_size?: unknown } }[] };
  if (!Array.isArray(body.models)) throw new Error('The local server response was not a valid Ollama model list.');
  return body.models.flatMap((model) => {
    if (typeof model.name !== 'string' || !model.name.trim()) return [];
    return [{
      name: model.name,
      size: typeof model.size === 'number' ? model.size : 0,
      modifiedAt: typeof model.modified_at === 'string' ? model.modified_at : '',
      parameterSize: typeof model.details?.parameter_size === 'string' ? model.details.parameter_size : '',
    }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export async function chatWithOllama(options: {
  endpoint: string;
  model: string;
  messages: OllamaMessage[];
  tools?: OllamaToolDefinition[];
  maxOutputTokens?: number;
  signal?: AbortSignal;
}): Promise<OllamaMessage> {
  const base = normalizeOllamaUrl(options.endpoint);
  const response = await boundedFetch(`${base}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      model: options.model,
      messages: options.messages,
      ...(options.tools?.length ? { tools: options.tools } : {}),
      stream: false,
      keep_alive: '5m',
      options: {
        temperature: 0.2,
        num_predict: options.maxOutputTokens ?? LOCAL_LIMITS.maxOutputTokens,
        num_ctx: LOCAL_LIMITS.contextTokens,
      },
    }),
  }, LOCAL_LIMITS.generationMs, options.signal);
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 800);
    throw new Error(`Ollama request failed (${response.status})${detail ? `: ${detail}` : ''}`);
  }
  const body = await response.json() as { message?: OllamaMessage; error?: string };
  if (body.error) throw new Error(body.error);
  if (!body.message || body.message.role !== 'assistant') throw new Error('Ollama returned no assistant message.');
  return {
    role: 'assistant',
    content: typeof body.message.content === 'string' ? body.message.content : '',
    ...(body.message.tool_calls?.length ? { tool_calls: body.message.tool_calls } : {}),
  };
}
