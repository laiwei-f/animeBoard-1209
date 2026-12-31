import { getTauriInvoke } from './links';

export type AiProvider = 'gemini' | 'openai' | 'openai-responses' | 'anthropic';

export interface AiApiConfig {
  provider: AiProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
  enableSearch: boolean;
  keenableSearch: boolean;
  keenableApiKey: string;
}

export interface AiApiProfile extends AiApiConfig {
  id: string;
  name: string;
}

export interface AiPatchWatchConfig {
  enabled: boolean;
  primaryDir: string;
  fallbackDirs: string[];
  webAiUrl?: string;
  autoOpenWebAiOnDownload?: boolean;
}

export interface AiConfigStore {
  activeProfileId: string;
  profiles: AiApiProfile[];
  patchWatch?: AiPatchWatchConfig;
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
export const DEFAULT_RESPONSES_BASE_URL = 'https://api.openai.com/v1';
export const DEFAULT_RESPONSES_MODEL = 'gpt-4.1-mini';
export const DEFAULT_ANTHROPIC_BASE_URL = 'https://api.anthropic.com';
export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-4-20250514';

export interface AiProviderMeta {
  id: AiProvider;
  label: string;
  shortLabel: string;
  defaultBaseUrl: string;
  defaultModel: string;
  keyPlaceholder: string;
}

export const AI_PROVIDER_LIST: AiProviderMeta[] = [
  {
    id: 'gemini',
    label: 'Gemini 官方格式',
    shortLabel: 'Gemini',
    defaultBaseUrl: DEFAULT_GEMINI_BASE_URL,
    defaultModel: DEFAULT_GEMINI_MODEL,
    keyPlaceholder: 'AIza...',
  },
  {
    id: 'openai',
    label: 'OpenAI 兼容格式',
    shortLabel: 'OpenAI',
    defaultBaseUrl: DEFAULT_OPENAI_BASE_URL,
    defaultModel: DEFAULT_OPENAI_MODEL,
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'openai-responses',
    label: 'OpenAI Responses',
    shortLabel: 'Responses',
    defaultBaseUrl: DEFAULT_RESPONSES_BASE_URL,
    defaultModel: DEFAULT_RESPONSES_MODEL,
    keyPlaceholder: 'sk-...',
  },
  {
    id: 'anthropic',
    label: 'Anthropic 原生',
    shortLabel: 'Claude',
    defaultBaseUrl: DEFAULT_ANTHROPIC_BASE_URL,
    defaultModel: DEFAULT_ANTHROPIC_MODEL,
    keyPlaceholder: 'sk-ant-...',
  },
];

export function getAiProviderMeta(provider: AiProvider): AiProviderMeta {
  return AI_PROVIDER_LIST.find((p) => p.id === provider) || AI_PROVIDER_LIST[0];
}

const KNOWN_DEFAULT_URLS = new Set(AI_PROVIDER_LIST.map((p) => p.defaultBaseUrl));
const KNOWN_DEFAULT_MODELS = new Set(AI_PROVIDER_LIST.map((p) => p.defaultModel));

export function isKnownDefaultBaseUrl(url: string): boolean {
  return KNOWN_DEFAULT_URLS.has(url.trim().replace(/\/+$/, ''));
}

export function isKnownDefaultModel(model: string): boolean {
  return KNOWN_DEFAULT_MODELS.has(model.trim());
}

const SYSTEM_PROMPT_ACG =
  '你是一个严谨的 ACG 资料整理助手。请严格按模板里的 _guide 规则补全字段，只返回合法的 JSON，不要输出多余解释，不确定就留空字符串 ""。';

export function getDefaultAiConfig(provider: AiProvider = 'gemini'): AiApiConfig {
  const meta = getAiProviderMeta(provider);
  return {
    provider: meta.id,
    apiKey: '',
    baseUrl: meta.defaultBaseUrl,
    model: meta.defaultModel,
    enableSearch: meta.id === 'gemini',
    keenableSearch: false,
    keenableApiKey: '',
  };
}

function parseProvider(raw: unknown): AiProvider {
  if (raw === 'openai' || raw === 'openai-responses' || raw === 'anthropic' || raw === 'gemini') {
    return raw;
  }
  return 'gemini';
}

function sanitizeAiConfig(raw: unknown): AiApiConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const provider = parseProvider(obj.provider);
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

export function generateAiProfileId(): string {
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getDefaultProfileName(cfg: AiApiConfig): string {
  const short = getAiProviderMeta(cfg.provider).shortLabel;
  const model = cfg.model.trim();
  return model ? `${short} · ${model}` : short;
}

function sanitizeProfile(raw: unknown, fallbackId: string): AiApiProfile {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const base = sanitizeAiConfig(obj);
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : fallbackId;
  const name =
    typeof obj.name === 'string' && obj.name.trim()
      ? obj.name.trim()
      : getDefaultProfileName(base);
  return { ...base, id, name };
}

export function sanitizeAiPatchWatchConfig(raw: unknown): AiPatchWatchConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const enabled = typeof obj.enabled === 'boolean' ? obj.enabled : true;
  const primaryDir = typeof obj.primaryDir === 'string' ? obj.primaryDir.trim() : '';
  const seen = new Set<string>();
  const primaryKey = primaryDir.replace(/[\\/]+$/, '').toLowerCase();
  const fallbackDirs: string[] = [];
  if (Array.isArray(obj.fallbackDirs)) {
    for (const item of obj.fallbackDirs) {
      if (fallbackDirs.length >= 8) break;
      const d = typeof item === 'string' ? item.trim() : '';
      if (!d) continue;
      const key = d.replace(/[\\/]+$/, '').toLowerCase();
      if (key === primaryKey || seen.has(key)) continue;
      seen.add(key);
      fallbackDirs.push(d);
    }
  }
  let webAiUrl = '';
  if (typeof obj.webAiUrl === 'string' && obj.webAiUrl.trim()) {
    const trimmedUrl = obj.webAiUrl.trim().slice(0, 500);
    try {
      const parsed = new URL(trimmedUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        webAiUrl = parsed.toString();
      }
    } catch {
      webAiUrl = '';
    }
  }
  const autoOpenWebAiOnDownload =
    typeof obj.autoOpenWebAiOnDownload === 'boolean' ? obj.autoOpenWebAiOnDownload : false;
  return { enabled, primaryDir, fallbackDirs, webAiUrl, autoOpenWebAiOnDownload };
}

function normalizeAiConfigStore(raw: unknown): AiConfigStore {
  if (raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).profiles)) {
    const obj = raw as Record<string, unknown>;
    const rawProfiles = obj.profiles as unknown[];
    const seen = new Set<string>();
    const profiles: AiApiProfile[] = [];
    rawProfiles.forEach((item, idx) => {
      let profile = sanitizeProfile(item, `profile_${idx + 1}`);
      if (seen.has(profile.id)) {
        profile = { ...profile, id: `${profile.id}_${idx + 1}` };
      }
      seen.add(profile.id);
      profiles.push(profile);
    });
    if (profiles.length > 0) {
      const requested = typeof obj.activeProfileId === 'string' ? obj.activeProfileId.trim() : '';
      const activeProfileId = profiles.some((p) => p.id === requested) ? requested : profiles[0].id;
      const patchWatch = obj.patchWatch ? sanitizeAiPatchWatchConfig(obj.patchWatch) : undefined;
      return patchWatch ? { activeProfileId, profiles, patchWatch } : { activeProfileId, profiles };
    }
  }

  // Legacy single-config object migration
  if (raw && typeof raw === 'object') {
    const base = sanitizeAiConfig(raw);
    const hasCustomData = Boolean(
      base.apiKey ||
        base.keenableApiKey ||
        base.provider !== 'gemini' ||
        !isKnownDefaultBaseUrl(base.baseUrl) ||
        !isKnownDefaultModel(base.model)
    );
    const profile: AiApiProfile = {
      ...base,
      id: 'default',
      name: hasCustomData ? getDefaultProfileName(base) : '默认方案',
    };
    return { activeProfileId: profile.id, profiles: [profile] };
  }

  const def = getDefaultAiConfig('gemini');
  const profile: AiApiProfile = { ...def, id: 'default', name: '默认方案' };
  return { activeProfileId: profile.id, profiles: [profile] };
}

export function getActiveAiProfile(store: AiConfigStore): AiApiProfile {
  return store.profiles.find((p) => p.id === store.activeProfileId) || store.profiles[0];
}

export function loadAiConfigStoreLocal(): AiConfigStore {
  try {
    const raw = localStorage.getItem(AI_CONFIG_LS_KEY);
    if (raw) {
      return normalizeAiConfigStore(JSON.parse(raw));
    }
  } catch {
    // ignore storage errors
  }
  return normalizeAiConfigStore(null);
}

export async function loadAiConfigStore(): Promise<AiConfigStore> {
  const local = loadAiConfigStoreLocal();
  const invoke = getTauriInvoke();
  if (!invoke) return local;
  try {
    const diskRaw = (await invoke('cmd_get_ai_config')) as string | null;
    if (diskRaw) {
      const parsed = normalizeAiConfigStore(JSON.parse(diskRaw));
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

export async function saveAiConfigStore(store: AiConfigStore): Promise<AiConfigStore> {
  const clean = normalizeAiConfigStore(store);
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

export function loadAiConfigLocal(): AiApiConfig {
  const active = getActiveAiProfile(loadAiConfigStoreLocal());
  return sanitizeAiConfig(active);
}

export async function loadAiConfig(): Promise<AiApiConfig> {
  const store = await loadAiConfigStore();
  return sanitizeAiConfig(getActiveAiProfile(store));
}

export async function saveAiConfig(cfg: AiApiConfig): Promise<AiApiConfig> {
  const clean = sanitizeAiConfig(cfg);
  const store = await loadAiConfigStore();
  const nextProfiles = store.profiles.map((p) =>
    p.id === store.activeProfileId ? { ...p, ...clean } : p
  );
  await saveAiConfigStore({
    activeProfileId: store.activeProfileId,
    profiles: nextProfiles,
    ...(store.patchWatch ? { patchWatch: store.patchWatch } : {}),
  });
  return clean;
}

export function isLocalEndpoint(baseUrl: string): boolean {
  const u = (baseUrl || '').toLowerCase();
  return u.includes('localhost') || u.includes('127.0.0.1');
}

export function hasUsableAiConfig(cfg: AiApiConfig): boolean {
  if (!cfg.baseUrl.trim() || !cfg.model.trim()) return false;
  if (cfg.apiKey.trim()) return true;
  return (cfg.provider === 'openai' || cfg.provider === 'openai-responses') && isLocalEndpoint(cfg.baseUrl);
}

interface HttpResult {
  status: number;
  body: string;
}

async function aiHttpRequest(
  method: 'GET' | 'POST',
  url: string,
  headers: Record<string, string>,
  bodyJson: string | undefined,
  timeoutSecs: number
): Promise<HttpResult> {
  const invoke = getTauriInvoke();
  if (invoke) {
    const cmd = method === 'GET' ? 'cmd_ai_get' : 'cmd_ai_complete';
    const args: Record<string, unknown> = {
      url,
      headers: Object.entries(headers).map(([k, v]) => `${k}: ${v}`),
      timeoutSecs,
    };
    if (method === 'POST') {
      args.bodyJson = bodyJson ?? '';
    }
    const res = (await invoke(cmd, args)) as { status?: number; body?: string };
    return {
      status: Number(res?.status) || 0,
      body: typeof res?.body === 'string' ? res.body : '',
    };
  }

  // Web mode: route public URLs through same-origin server proxy to avoid CORS blocks
  const useProxy = !isLocalEndpoint(url);
  if (useProxy) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), (timeoutSecs + 5) * 1000);
    try {
      const proxyResp = await fetch('/api/ai-proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          method,
          url,
          headers,
          bodyJson: method === 'POST' ? bodyJson ?? '' : undefined,
          timeoutSecs,
        }),
        signal: controller.signal,
      });
      if (proxyResp.status !== 404) {
        const text = await proxyResp.text();
        let parsed: Record<string, unknown> | null = null;
        try {
          parsed = JSON.parse(text) as Record<string, unknown>;
        } catch {
          parsed = null;
        }
        if (proxyResp.ok && parsed && typeof parsed.status === 'number') {
          return {
            status: parsed.status,
            body: typeof parsed.body === 'string' ? parsed.body : '',
          };
        }
        const errText =
          (parsed && typeof parsed.error === 'string' && parsed.error) ||
          `代理请求失败 (${proxyResp.status})`;
        throw new Error(errText);
      }
      // If /api/ai-proxy is unavailable (e.g. static deployment), fall through to direct fetch
    } finally {
      window.clearTimeout(timer);
    }
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutSecs * 1000);
  try {
    const resp = await fetch(url, {
      method,
      headers:
        method === 'POST'
          ? { 'Content-Type': 'application/json', ...headers }
          : { Accept: 'application/json', ...headers },
      body: method === 'POST' ? bodyJson : undefined,
      signal: controller.signal,
    });
    const text = await resp.text();
    return { status: resp.status, body: text };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('请求超时，请检查接口地址或网络状况');
    }
    throw new Error('浏览器直连失败（可能被跨域拦截或无法访问该地址）；如在桌面端请确认已重新打包 EXE');
  } finally {
    window.clearTimeout(timer);
  }
}

async function postJsonRequest(
  url: string,
  bodyObj: unknown,
  headers: Record<string, string>,
  timeoutSecs = 90
): Promise<HttpResult> {
  return aiHttpRequest('POST', url, headers, JSON.stringify(bodyObj), timeoutSecs);
}

async function getJsonRequest(
  url: string,
  headers: Record<string, string>,
  timeoutSecs = 25
): Promise<HttpResult> {
  return aiHttpRequest('GET', url, headers, undefined, timeoutSecs);
}

function resolveGeminiBase(rawBaseUrl: string): string {
  return rawBaseUrl.trim().replace(/\/+$/, '').replace(/\/v1beta$/i, '');
}

function resolveOpenAiBase(rawBaseUrl: string): string {
  return rawBaseUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .replace(/\/responses$/i, '');
}

function resolveAnthropicBase(rawBaseUrl: string): string {
  return rawBaseUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/v1\/messages$/i, '')
    .replace(/\/messages$/i, '')
    .replace(/\/v1$/i, '');
}

function buildAnthropicHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
  };
  if (!getTauriInvoke()) {
    headers['anthropic-dangerous-direct-browser-access'] = 'true';
  }
  return headers;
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

  if (cfg.provider === 'openai-responses') {
    const openaiBase = resolveOpenAiBase(base);
    const url = `${openaiBase}/responses`;
    const headers: Record<string, string> = {};
    if (cfg.apiKey) {
      headers.Authorization = `Bearer ${cfg.apiKey}`;
    }
    const body: Record<string, unknown> = {
      model: cfg.model,
      instructions: SYSTEM_PROMPT_ACG,
      input: promptText,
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
    let text = typeof parsed.output_text === 'string' ? parsed.output_text.trim() : '';
    if (!text && Array.isArray(parsed.output)) {
      const chunks: string[] = [];
      for (const item of parsed.output) {
        if (!item || typeof item !== 'object') continue;
        const outObj = item as Record<string, unknown>;
        if (!Array.isArray(outObj.content)) continue;
        for (const c of outObj.content) {
          if (!c || typeof c !== 'object') continue;
          const part = c as Record<string, unknown>;
          if (
            (part.type === 'output_text' || part.type === 'text') &&
            typeof part.text === 'string'
          ) {
            chunks.push(part.text);
          }
        }
      }
      text = chunks.join('').trim();
    }
    if (!text) {
      throw new Error('AI 未返回有效内容，请重试或换个模型');
    }
    return text;
  }

  if (cfg.provider === 'anthropic') {
    const anthropicBase = resolveAnthropicBase(base);
    const url = `${anthropicBase}/v1/messages`;
    const headers = buildAnthropicHeaders(cfg.apiKey);
    const body = {
      model: cfg.model,
      max_tokens: 8192,
      temperature: 0.2,
      system: SYSTEM_PROMPT_ACG,
      messages: [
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
    const content = Array.isArray(parsed.content) ? parsed.content : [];
    const text = content
      .map((c) => {
        if (!c || typeof c !== 'object') return '';
        const part = c as Record<string, unknown>;
        return part.type === 'text' && typeof part.text === 'string' ? part.text : '';
      })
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
        content: SYSTEM_PROMPT_ACG,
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
  const rawContent = message?.content;
  const text = (
    typeof rawContent === 'string'
      ? rawContent
      : Array.isArray(rawContent)
        ? rawContent
            .map((part) =>
              part && typeof part === 'object' && typeof (part as Record<string, unknown>).text === 'string'
                ? ((part as Record<string, unknown>).text as string)
                : ''
            )
            .join('')
        : ''
  ).trim();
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
    const snippet = rawSnippet.length > 1000 ? `${rawSnippet.slice(0, 1000)}...` : rawSnippet;
    const pubRaw = typeof obj.published_at === 'string' ? obj.published_at.trim() : '';
    const publishedAt = /^\d{4}-\d{2}-\d{2}/.test(pubRaw) ? pubRaw.slice(0, 10) : undefined;
    if (!title && !snippet) continue;
    items.push({ title, url: link, snippet, publishedAt });
    if (items.length >= 10) break;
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

  if (block === 'series_source_patch' || block === 'source') {
    if (type) baseParts.push(type);
    const hasPopulatedVols =
      Array.isArray(obj.volumes) &&
      obj.volumes.some((v) => {
        if (!v || typeof v !== 'object') return false;
        const rec = v as Record<string, unknown>;
        return (
          (typeof rec.name === 'string' && rec.name.trim() !== '') ||
          (typeof rec.date === 'string' && rec.date.trim() !== '') ||
          (typeof rec.intro === 'string' && rec.intro.trim() !== '')
        );
      });
    const unit = typeof obj.unit === 'string' && obj.unit.trim() ? obj.unit.trim() : '卷';
    if (!hasPopulatedVols) {
      baseParts.push('原作 漫画 轻小说 外传 最新卷数 话数 完结状态 发售日期 简介');
    } else if (unit === '话' || unit === '章') {
      baseParts.push(`最新${unit}数 完结状态 各${unit} 刊载日期 标题 简介 同系列其他原作`);
    } else {
      baseParts.push(`最新${unit}数 完结状态 各${unit} 发售日期 标题 简介 同系列其他原作`);
    }
  } else {
    baseParts.push('动画 播出日期 各话标题 分集简介');
    const extraTypes = new Set<string>();
    if (Array.isArray(obj.extraEpisodes)) {
      for (const item of obj.extraEpisodes) {
        if (!item || typeof item !== 'object') continue;
        const exType =
          typeof (item as Record<string, unknown>).type === 'string'
            ? ((item as Record<string, unknown>).type as string).trim()
            : '';
        if (exType) extraTypes.add(exType);
      }
    }
    if (extraTypes.size > 0) {
      baseParts.push(...Array.from(extraTypes).slice(0, 4));
    } else {
      baseParts.push('OVA 特别篇');
    }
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

  if (cfg.keenableSearch) {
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
            '【联网搜索辅助参考（来自 Keenable，摘要通常并不完整）】',
            ...lines,
            '',
            '使用说明：以上搜索摘要仅用于补充最新动态与核对关键日期/名称。请务必结合上述资料【与你自身已有的可靠知识】一起完整填写所有字段（包括正篇及 OVA/OAD/SP/特别篇每集的标题和简介、各卷/各话/各章的标题与发售/刊载日期）。不要因为某集、某卷、某话或某特典未出现在摘要里就留空！若资料与你的记忆冲突，以资料中更新更准的信息为准；仅当你完全不了解该条目时才留空字符串 ""。',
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
    '2. 不要修改 _block、sourceId、animeId，以及已有项的 kind 和 volNo（若分割放送续作需更新 startEp，请同步调整正篇 episodes 的真实 epNo）。',
    '3. 不确定的日期、标题或简介请保留空字符串 ""，不要编造。',
    '4. 数组中的每一集、每一卷及每条 OVA/OAD/SP/特别篇的 episodeDetails（epNo 1~count）都必须逐项完整补全，不要偷懒只填第 1 集或省略后续集数；若条目较多，请将每条简介精简为 1 句以确保全部填完。',
    '5. 若为 series_source_patch（系列原作），请先核实该系列的全部主要原作载体（漫画/轻小说/小说/外传/续作/小说化等）以及最新已发布总数（total）与完结状态（status：连载中/已完结）。若模板 volumes 尚无已填内容，请按最核心的原始载体核实并修正 type 与最合适的 unit（"卷" / "话" / "章"：轻小说/实体小说/有单行本的漫画优先选 "卷"，仅连载或按话更新的漫画选 "话"，分章连载的小说选 "章"）；若模板已有已填条目，则沿用模板 unit。无论选择哪一种，unit、total 与 volumes 必须严格按同一单位填写，绝不混用卷数与话数。除当前主条目外，若该系列还有其他独立书名或不同载体的原作，请逐部写入 relatedSources 数组（含 title、subSeries（子系列名，如 "正篇"/"外传"/"衍生"/"小说化"，尽量复用已有子系列）、type、status、unit、total、note、links；全 1~5 条的短篇可附 volumes 明细，长篇可留空 volumes: [] 避免截断）；没有其他原作则留空 []。',
    '6. 严禁把剧场版 / 电影（Movie / 剧场版 / 剧场动画）新增到 extraEpisodes（OVA/OAD/SP/特别篇）中，剧场版应作为独立条目处理。',
    '7. 请根据查询结果客观判断 entryKind、startEp 和 totalEp：只有核实作品确实是剧场版 / 院线电影时才将 entryKind 设为 "movie"（不要把 TV / OVA 误改）；若该条目是同一季分割放送的下半部分/续播（例如 Part 2、第2季度、下半季等，官方总集数接续前作非第1集开始），请务必更新 startEp 为真实起始集号（如 13），并按 startEp ~ startEp+totalEp-1 填写 episodes 的 epNo（如 13~25）；totalEp 按本条目实际集数 / 部数填写（单部电影填 1，Part 2 共 13 集填 13），确认已完结 / 已上映才将 isCompleted 设为 true 并填写 completedYear / completedMonth。',
    '',
    ...(searchContext ? [searchContext] : []),
    templateJson,
  ].join('\n');
  try {
    const text = await callAiRaw(cfg, prompt, 120);
    return { text, searchCount, searchWarning };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const isQuotaError = msg.includes('(429)') || /quota|resource_exhausted/i.test(msg);
    if (cfg.provider === 'gemini' && cfg.enableSearch && isQuotaError) {
      options?.onStatus?.('联网搜索额度不足，正在改为直接生成...');
      const text = await callAiRaw({ ...cfg, enableSearch: false }, prompt, 120);
      return {
        text,
        searchCount: 0,
        searchWarning:
          'Google 联网搜索触发额度限制 (429)，已自动关闭联网搜索并用模型自身知识生成；也可在接口设置中关闭该选项避免等待。',
      };
    }
    throw err;
  }
}

export async function fetchAiModels(
  config: AiApiConfig,
  timeoutSecs = 25
): Promise<AiModelOption[]> {
  const cfg = sanitizeAiConfig(config);
  if (!cfg.baseUrl.trim()) {
    throw new Error('请先填写接口地址（Base URL）');
  }
  const needsKey = !(
    (cfg.provider === 'openai' || cfg.provider === 'openai-responses') &&
    isLocalEndpoint(cfg.baseUrl)
  );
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

  if (cfg.provider === 'anthropic') {
    const anthropicBase = resolveAnthropicBase(cfg.baseUrl);
    const url = `${anthropicBase}/v1/models`;
    const headers = buildAnthropicHeaders(cfg.apiKey);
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
    const rawList = Array.isArray(parsed.data) ? parsed.data : [];
    const seen = new Set<string>();
    const options: AiModelOption[] = [];
    for (const item of rawList) {
      if (!item || typeof item !== 'object') continue;
      const m = item as Record<string, unknown>;
      const id = typeof m.id === 'string' ? m.id.trim() : '';
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const displayName = typeof m.display_name === 'string' ? m.display_name.trim() : '';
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

  // OpenAI-compatible / Responses models list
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
