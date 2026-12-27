import { getTauriInvoke } from './links';

export type AiProvider = 'gemini' | 'openai';

export interface AiApiConfig {
  provider: AiProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
  enableSearch: boolean;
  keenableSearch: boolean;
  keenableApiKey: string;
}

export interface KeenableSearchResult {
  title: string;
  url: string;
  snippet: string;
  publishedAt?: string;
}

export interface AiPatchCompletionResult {
  text: string;
  searchCount: number;
  searchWarning?: string;
}

export interface AiModelOption {
  id: string;
  label?: string;
}

const AI_CONFIG_LS_KEY = 'anime_tracker_ai_api_config_v1';

export const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com';
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
export const DEFAULT_OPENAI_BASE_URL = 'https://api.deepseek.com/v1';
export const DEFAULT_OPENAI_MODEL = 'deepseek-chat';

export function getDefaultAiConfig(provider: AiProvider = 'gemini'): AiApiConfig {
  if (provider === 'openai') {
    return {
      provider: 'openai',
      apiKey: '',
      baseUrl: DEFAULT_OPENAI_BASE_URL,
      model: DEFAULT_OPENAI_MODEL,
      enableSearch: false,
      keenableSearch: false,
      keenableApiKey: '',
    };
  }
  return {
    provider: 'gemini',
    apiKey: '',
    baseUrl: DEFAULT_GEMINI_BASE_URL,
    model: DEFAULT_GEMINI_MODEL,
    enableSearch: true,
    keenableSearch: false,
    keenableApiKey: '',
  };
}

function sanitizeAiConfig(raw: unknown): AiApiConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const provider: AiProvider = obj.provider === 'openai' ? 'openai' : 'gemini';
  const def = getDefaultAiConfig(provider);
  return {
    provider,
    apiKey: typeof obj.apiKey === 'string' ? obj.apiKey.trim() : '',
    baseUrl:
      typeof obj.baseUrl === 'string' && obj.baseUrl.trim()
        ? obj.baseUrl.trim().replace(/\/+$/, '')
        : def.baseUrl,
    model: typeof obj.model === 'string' && obj.model.trim() ? obj.model.trim() : def.model,
    enableSearch: typeof obj.enableSearch === 'boolean' ? obj.enableSearch : def.enableSearch,
    keenableSearch: typeof obj.keenableSearch === 'boolean' ? obj.keenableSearch : false,
    keenableApiKey: typeof obj.keenableApiKey === 'string' ? obj.keenableApiKey.trim() : '',
  };
}

export function loadAiConfigLocal(): AiApiConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_LS_KEY);
    if (raw) {
      return sanitizeAiConfig(JSON.parse(raw));
    }
  } catch {
    // ignore storage errors
  }
  return getDefaultAiConfig('gemini');
}

export async function loadAiConfig(): Promise<AiApiConfig> {
  const local = loadAiConfigLocal();
  const invoke = getTauriInvoke();
  if (!invoke) return local;
  try {
    const diskRaw = (await invoke('cmd_get_ai_config')) as string | null;
    if (diskRaw) {
      const parsed = sanitizeAiConfig(JSON.parse(diskRaw));
      try {
        localStorage.setItem(AI_CONFIG_LS_KEY, JSON.stringify(parsed));
      } catch {
        // ignore
      }
      return parsed;
    }
  } catch {
    // fallback to localStorage
  }
  return local;
}

export async function saveAiConfig(cfg: AiApiConfig): Promise<AiApiConfig> {
  const clean = sanitizeAiConfig(cfg);
  const json = JSON.stringify(clean, null, 2);
  try {
    localStorage.setItem(AI_CONFIG_LS_KEY, json);
  } catch {
    // ignore
  }
  const invoke = getTauriInvoke();
  if (invoke) {
    try {
      await invoke('cmd_save_ai_config', { json });
    } catch {
      // ignore disk sync failure
    }
  }
  return clean;
}

export function isLocalEndpoint(baseUrl: string): boolean {
  const u = (baseUrl || '').toLowerCase();
  return u.includes('localhost') || u.includes('127.0.0.1');
}

export function hasUsableAiConfig(cfg: AiApiConfig): boolean {
  if (!cfg.baseUrl.trim() || !cfg.model.trim()) return false;
  if (cfg.apiKey.trim()) return true;
  return cfg.provider === 'openai' && isLocalEndpoint(cfg.baseUrl);
}

interface HttpResult {
  status: number;
  body: string;
}

async function postJsonRequest(
  url: string,
  bodyObj: unknown,
  headers: Record<string, string>,
  timeoutSecs = 90
): Promise<HttpResult> {
  const bodyJson = JSON.stringify(bodyObj);
  const invoke = getTauriInvoke();
  if (invoke) {
    const res = (await invoke('cmd_ai_complete', {
      url,
      bodyJson,
      headers: Object.entries(headers).map(([k, v]) => `${k}: ${v}`),
      timeoutSecs,
    })) as { status?: number; body?: string };
    return {
      status: Number(res?.status) || 0,
      body: typeof res?.body === 'string' ? res.body : '',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutSecs * 1000);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: bodyJson,
      signal: controller.signal,
    });
    const text = await resp.text();
    return { status: resp.status, body: text };
  } finally {
    window.clearTimeout(timer);
  }
}

async function getJsonRequest(
  url: string,
  headers: Record<string, string>,
  timeoutSecs = 25
): Promise<HttpResult> {
  const invoke = getTauriInvoke();
  if (invoke) {
    const res = (await invoke('cmd_ai_get', {
      url,
      headers: Object.entries(headers).map(([k, v]) => `${k}: ${v}`),
      timeoutSecs,
    })) as { status?: number; body?: string };
    return {
      status: Number(res?.status) || 0,
      body: typeof res?.body === 'string' ? res.body : '',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutSecs * 1000);
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...headers,
      },
      signal: controller.signal,
    });
    const text = await resp.text();
    return { status: resp.status, body: text };
  } finally {
    window.clearTimeout(timer);
  }
}

function resolveGeminiBase(rawBaseUrl: string): string {
  return rawBaseUrl.trim().replace(/\/+$/, '').replace(/\/v1beta$/i, '');
}

function resolveOpenAiBase(rawBaseUrl: string): string {
  return rawBaseUrl.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
}

function extractApiError(status: number, body: string): string {
  try {
    const parsed = JSON.parse(body) as Record<string, unknown>;
    const err = parsed?.error;
    if (err && typeof err === 'object') {
      const msg = (err as Record<string, unknown>).message;
      if (typeof msg === 'string' && msg.trim()) {
        return `请求失败 (${status})：${msg.trim()}`;
      }
    }
    if (typeof parsed?.message === 'string' && parsed.message.trim()) {
      return `请求失败 (${status})：${parsed.message.trim()}`;
    }
  } catch {
    // ignore json parse failure
  }
  const snippet = body.trim().slice(0, 160);
  return snippet ? `请求失败 (${status})：${snippet}` : `请求失败 (${status})，请检查接口地址、密钥或代理设置`;
}

export async function callAiRaw(config: AiApiConfig, promptText: string, timeoutSecs = 90): Promise<string> {
  const cfg = sanitizeAiConfig(config);
  if (!hasUsableAiConfig(cfg)) {
    throw new Error('请先在「AI 接口设置」中填写 API Key');
  }

  const base = cfg.baseUrl.replace(/\/+$/, '');
  if (cfg.provider === 'gemini') {
    const geminiBase = resolveGeminiBase(base);
    const url = `${geminiBase}/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;
    const body: Record<string, unknown> = {
      contents: [
        {
          role: 'user',
          parts: [{ text: promptText }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
      },
    };
    if (cfg.enableSearch) {
      body.tools = [{ google_search: {} }];
    }
    const headers: Record<string, string> = {
      'x-goog-api-key': cfg.apiKey,
    };
    const res = await postJsonRequest(url, body, headers, timeoutSecs);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(extractApiError(res.status, res.body));
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(res.body) as Record<string, unknown>;
    } catch {
      throw new Error('接口返回的不是合法 JSON 响应');
    }
    const candidates = Array.isArray(parsed.candidates) ? parsed.candidates : [];
    const first = candidates[0] as Record<string, unknown> | undefined;
    const content = first?.content as Record<string, unknown> | undefined;
    const parts = Array.isArray(content?.parts) ? content.parts : [];
    const text = parts
      .map((p) => (p && typeof p === 'object' ? String((p as Record<string, unknown>).text || '') : ''))
      .join('')
      .trim();
    if (!text) {
      throw new Error('AI 未返回有效内容，请重试或换个模型');
    }
    return text;
  }

  // OpenAI-compatible chat completions
  const openaiBase = resolveOpenAiBase(base);
  const url = `${openaiBase}/chat/completions`;
  const headers: Record<string, string> = {};
  if (cfg.apiKey) {
    headers.Authorization = `Bearer ${cfg.apiKey}`;
  }
  const body = {
    model: cfg.model,
    temperature: 0.2,
    messages: [
      {
        role: 'system',
        content: '你是一个严谨的 ACG 资料整理助手。请严格按模板里的 _guide 规则补全字段，只返回合法的 JSON，不要输出多余解释，不确定就留空字符串 ""。',
      },
      {
        role: 'user',
        content: promptText,
      },
    ],
  };
  const res = await postJsonRequest(url, body, headers, timeoutSecs);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(extractApiError(res.status, res.body));
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(res.body) as Record<string, unknown>;
  } catch {
    throw new Error('接口返回的不是合法 JSON 响应');
  }
  const choices = Array.isArray(parsed.choices) ? parsed.choices : [];
  const first = choices[0] as Record<string, unknown> | undefined;
  const message = first?.message as Record<string, unknown> | undefined;
  const text = typeof message?.content === 'string' ? message.content.trim() : '';
  if (!text) {
    throw new Error('AI 未返回有效内容，请重试或换个模型');
  }
  return text;
}

export async function searchKeenable(
  query: string,
  apiKey?: string,
  timeoutSecs = 20
): Promise<KeenableSearchResult[]> {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) {
    throw new Error('搜索关键词为空');
  }
  const cleanKey = (apiKey || '').trim();
  const url = cleanKey
    ? 'https://api.keenable.ai/v1/search'
    : 'https://api.keenable.ai/v1/search/public';
  const headers: Record<string, string> = cleanKey
    ? { 'X-API-Key': cleanKey }
    : { 'X-Keenable-Title': 'AnimeTracker' };

  const res = await postJsonRequest(url, { query: trimmedQuery }, headers, timeoutSecs);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(extractApiError(res.status, res.body));
  }
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(res.body) as Record<string, unknown>;
  } catch {
    throw new Error('Keenable 返回的不是合法 JSON');
  }
  const rawResults = Array.isArray(parsed.results) ? parsed.results : [];
  const items: KeenableSearchResult[] = [];
  for (const r of rawResults) {
    if (!r || typeof r !== 'object') continue;
    const obj = r as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    const link = typeof obj.url === 'string' ? obj.url.trim() : '';
    const rawSnippet = typeof obj.snippet === 'string' ? obj.snippet.replace(/\s+/g, ' ').trim() : '';
    const snippet = rawSnippet.length > 360 ? `${rawSnippet.slice(0, 360)}...` : rawSnippet;
    const pubRaw = typeof obj.published_at === 'string' ? obj.published_at.trim() : '';
    const publishedAt = /^\d{4}-\d{2}-\d{2}/.test(pubRaw) ? pubRaw.slice(0, 10) : undefined;
    if (!title && !snippet) continue;
    items.push({ title, url: link, snippet, publishedAt });
    if (items.length >= 8) break;
  }
  return items;
}

function buildSearchQueryFromTemplate(templateData: unknown, fallbackTitle?: string): string {
  const obj =
    templateData && typeof templateData === 'object'
      ? (templateData as Record<string, unknown>)
      : {};
  const block = typeof obj._block === 'string' ? obj._block : '';
  const seriesName = typeof obj.seriesName === 'string' ? obj.seriesName.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const jpTitle = typeof obj.jpTitle === 'string' ? obj.jpTitle.trim() : '';
  const type = typeof obj.type === 'string' ? obj.type.trim() : '';
  const mainName = title || seriesName || (fallbackTitle || '').trim();
  const baseParts: string[] = [];
  if (mainName) baseParts.push(mainName);
  if (jpTitle && jpTitle !== mainName) baseParts.push(jpTitle);

  if (block === 'source') {
    if (type) baseParts.push(type);
    baseParts.push('各卷 发售日期 标题');
  } else {
    baseParts.push('动画 播出日期 各话标题');
  }
  return baseParts.join(' ').trim();
}

export async function requestAiPatchCompletion(
  config: AiApiConfig,
  templateData: unknown,
  options?: { targetTitle?: string; onStatus?: (msg: string) => void }
): Promise<AiPatchCompletionResult> {
  const cfg = sanitizeAiConfig(config);
  let searchContext = '';
  let searchCount = 0;
  let searchWarning: string | undefined;

  if (cfg.provider === 'openai' && cfg.keenableSearch) {
    const query = buildSearchQueryFromTemplate(templateData, options?.targetTitle);
    if (query) {
      options?.onStatus?.('正在通过 Keenable 联网搜索...');
      try {
        const results = await searchKeenable(query, cfg.keenableApiKey, 20);
        searchCount = results.length;
        if (results.length > 0) {
          const lines = results.map((r, i) => {
            const meta = [r.publishedAt ? `日期:${r.publishedAt}` : '', r.url ? `来源:${r.url}` : '']
              .filter(Boolean)
              .join(' | ');
            return `[${i + 1}] ${r.title || '无标题'}${meta ? ` (${meta})` : ''}\n${r.snippet}`;
          });
          searchContext = [
            '【联网搜索参考资料（来自 Keenable）】',
            ...lines,
            '',
            '请优先依据上述搜索资料核对并填写日期、标题与简介；若资料中未提及且你不确定，请留空字符串 ""，不要编造。',
            '',
          ].join('\n');
        } else {
          searchWarning = 'Keenable 未搜到相关网页，已仅使用模型自身知识生成';
        }
      } catch (err) {
        const detail = err instanceof Error ? err.message : '搜索请求失败';
        searchWarning = `Keenable 搜索失败（${detail}），已改为仅使用模型自身知识生成`;
      }
    }
  }

  options?.onStatus?.('AI 查询生成中...');
  const templateJson = JSON.stringify(templateData, null, 2);
  const prompt = [
    '请根据下面的 JSON 模板与其顶部的 _guide 规则，查询并补全其中空缺的字段。',
    '严格要求：',
    '1. 仅返回补全后的合法 JSON 对象，不要附加任何说明文字。',
    '2. 不要修改 _block、sourceId、animeId、kind、volNo、epNo。',
    '3. 不确定的日期、标题或简介请保留空字符串 ""，不要编造。',
    '',
    ...(searchContext ? [searchContext] : []),
    templateJson,
  ].join('\n');
  const text = await callAiRaw(cfg, prompt, 120);
  return { text, searchCount, searchWarning };
}

export async function fetchAiModels(
  config: AiApiConfig,
  timeoutSecs = 25
): Promise<AiModelOption[]> {
  const cfg = sanitizeAiConfig(config);
  if (!cfg.baseUrl.trim()) {
    throw new Error('请先填写接口地址（Base URL）');
  }
  const needsKey = !(cfg.provider === 'openai' && isLocalEndpoint(cfg.baseUrl));
  if (needsKey && !cfg.apiKey.trim()) {
    throw new Error('请先填写 API Key');
  }

  if (cfg.provider === 'gemini') {
    const geminiBase = resolveGeminiBase(cfg.baseUrl);
    const url = `${geminiBase}/v1beta/models?pageSize=200`;
    const headers: Record<string, string> = {
      'x-goog-api-key': cfg.apiKey,
    };
    const res = await getJsonRequest(url, headers, timeoutSecs);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(extractApiError(res.status, res.body));
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(res.body) as Record<string, unknown>;
    } catch {
      throw new Error('接口返回的不是合法 JSON 响应');
    }
    const rawList = Array.isArray(parsed.models) ? parsed.models : [];
    const seen = new Set<string>();
    const options: AiModelOption[] = [];
    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const methods = Array.isArray(obj.supportedGenerationMethods)
        ? obj.supportedGenerationMethods.map((m) => String(m))
        : null;
      if (methods && methods.length > 0 && !methods.includes('generateContent')) {
        continue;
      }
      const rawName = typeof obj.name === 'string' ? obj.name.trim() : '';
      const id = rawName.replace(/^models\//i, '');
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const displayName = typeof obj.displayName === 'string' ? obj.displayName.trim() : '';
      options.push({
        id,
        label: displayName && displayName !== id ? displayName : undefined,
      });
    }
    if (options.length === 0) {
      throw new Error('未获取到可用模型，请确认接口地址与密钥权限');
    }
    options.sort((a, b) => a.id.localeCompare(b.id));
    return options;
  }

  // OpenAI-compatible models list
  const openaiBase = resolveOpenAiBase(cfg.baseUrl);
  const url = `${openaiBase}/models`;
  const headers: Record<string, string> = {};
  if (cfg.apiKey) {
    headers.Authorization = `Bearer ${cfg.apiKey}`;
  }
  const res = await getJsonRequest(url, headers, timeoutSecs);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(extractApiError(res.status, res.body));
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(res.body);
  } catch {
    throw new Error('接口返回的不是合法 JSON 响应');
  }
  const obj = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? (parsed as Record<string, unknown>)
    : null;
  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(obj?.data)
      ? obj.data
      : Array.isArray(obj?.models)
        ? obj.models
        : [];
  const seen = new Set<string>();
  const options: AiModelOption[] = [];
  for (const item of rawList) {
    let id = '';
    if (typeof item === 'string') {
      id = item.trim();
    } else if (item && typeof item === 'object') {
      const m = item as Record<string, unknown>;
      id =
        (typeof m.id === 'string' && m.id.trim()) ||
        (typeof m.name === 'string' && m.name.trim()) ||
        '';
    }
    if (!id || seen.has(id)) continue;
    seen.add(id);
    options.push({ id });
  }
  if (options.length === 0) {
    throw new Error('未获取到可用模型，请确认接口是否支持 /models 查询');
  }
  options.sort((a, b) => a.id.localeCompare(b.id));
  return options;
}
