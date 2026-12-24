import { afterEach, describe, expect, it, vi } from 'vitest';
import { chatWithOllama, discoverOllamaModels, LOCAL_LIMITS, normalizeOllamaUrl } from '@/lib/builder/ollama';
import { compactToolResult, validationErrorMessages } from '@/lib/builder/local-tools';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Ollama discovery', () => {
  it('discovers, normalizes and sorts installed models', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ models: [
      { name: 'qwen3:8b', size: 5_000_000_000, modified_at: '2026-01-01', details: { parameter_size: '8B' } },
      { name: 'llama3.2:3b', size: 3_000_000_000, details: { parameter_size: '3B' } },
      { size        : 123 },
    ] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const models = await discoverOllamaModels('http://127.0.0.1:11434/');
    expect(models.map(model => model.name)).toEqual(['llama3.2:3b', 'qwen3:8b']);
    expect(models[1]?.parameterSize).toBe('8B');
    expect(fetchMock).toHaveBeenCalledWith('http://127.0.0.1:11434/api/tags', expect.objectContaining({ cache: 'no-store' }));
  });

  it('stops discovery after five seconds instead of hanging', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn().mockImplementation((_url, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    })));
    const pending = discoverOllamaModels('http://localhost:11434');
    const assertion = expect(pending).rejects.toThrow('5 seconds');
    await vi.advanceTimersByTimeAsync(5_001);
    await assertion;
    expect(vi.getTimerCount()).toBe(0);
    expect(LOCAL_LIMITS.discoveryMs).toBe(5_000);
  });

  it('only connects to loopback addresses without embedded credentials', () => {
    expect(normalizeOllamaUrl('https://localhost:11434/')).toBe('https://localhost:11434');
    expect(() => normalizeOllamaUrl('http://192.168.1.20:11434')).toThrow('only connects to this device');
    expect(normalizeOllamaUrl('https://my-pc.trycloudflare.com/')).toBe('https://my-pc.trycloudflare.com');
    expect(() => normalizeOllamaUrl('http://user:pass@localhost:11434')).toThrow('without credentials');
  });
});

describe('local generation safeguards', () => {
  it('uses concrete time, step, search, repair and context limits', () => {
    expect(LOCAL_LIMITS.generationMs).toBe(120_000);
    expect(LOCAL_LIMITS.maxSteps).toBe(12);
    expect(LOCAL_LIMITS.maxSearches).toBe(2);
    expect(LOCAL_LIMITS.maxRepairAttempts).toBe(4);
    expect(LOCAL_LIMITS.contextTokens).toBe(16_384);
    expect(LOCAL_LIMITS.maxOutputTokens).toBe(2_048);
  });

  it('sends tools to Ollama and returns real tool calls', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: { role: 'assistant', content: '', tool_calls: [{ function: { name: 'list_project_files', arguments: {} } }] } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const message = await chatWithOllama({ endpoint: 'http://localhost:11434', model: 'qwen3:8b', messages: [{ role: 'user', content: 'List files' }], tools: [{ type: 'function', function: { name: 'list_project_files', description: 'List files', parameters: { type: 'object' } } }] });
    expect(message.tool_calls?.[0]?.function.name).toBe('list_project_files');
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(body.stream).toBe(false);
    expect(body.options.num_ctx).toBe(16_384);
    expect(body.tools).toHaveLength(1);
  });

  it('bounds tool output returned to the local model', () => {
    expect(compactToolResult({ content: 'x'.repeat(20_000) })).toHaveLength(12_000);
    expect(LOCAL_LIMITS.maxToolResultChars).toBe(12_000);
  });

  it('turns failed source validation into reusable error signatures', () => {
    expect(validationErrorMessages({ ok: true, issues: [] } as never)).toEqual([]);
    expect(validationErrorMessages({ ok: false, issues: [{ file: 'src/App.tsx', message: 'Missing import' }] } as never)).toEqual(['src/App.tsx: Missing import']);
  });
});
