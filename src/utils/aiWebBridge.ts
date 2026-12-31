import { getTauriInvoke } from './links';

export interface AiPatchWebBridgeJobInfo {
  port: number;
  token: string;
  jobId: string;
}

export interface AiPatchWebBridgeResult {
  jobId: string;
  content: string;
  sourceUrl: string;
  receivedMs: number;
}

const DEFAULT_WEB_AI_MATCHES = [
  'https://chatgpt.com/*',
  'https://chat.openai.com/*',
  'https://gemini.google.com/*',
  'https://claude.ai/*',
  'https://chat.deepseek.com/*',
  'https://kimi.moonshot.cn/*',
  'https://www.kimi.com/*',
  'https://www.doubao.com/*',
  'https://chat.qwen.ai/*',
  'https://yuanbao.tencent.com/*',
  'https://tongyi.aliyun.com/*',
  'https://poe.com/*',
  'https://grok.com/*',
  'https://www.perplexity.ai/*',
];

export const WEB_AI_QUICK_PRESETS: Array<{ label: string; url: string }> = [
  { label: 'Gemini', url: 'https://gemini.google.com/app' },
  { label: 'ChatGPT', url: 'https://chatgpt.com/' },
  { label: 'DeepSeek', url: 'https://chat.deepseek.com/' },
  { label: 'Claude', url: 'https://claude.ai/new' },
  { label: 'Kimi', url: 'https://www.kimi.com/' },
];

export function normalizeWebAiUrl(raw: string): string {
  const trimmed = String(raw || '').trim().slice(0, 500);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function buildWebAiPrompt(targetTitle: string): string {
  const name = String(targetTitle || '').trim();
  const label = name ? `《${name}》` : '该条目';
  return `请读取附件 JSON 模板中的 _guide 规则，联网查询并完整补全${label}的空缺字段。若为系列原作，请先核实该系列的全部主要原作载体（漫画/轻小说/外传/续作/小说化等）与最新已发布总数（total）、完结状态（status）：若模板 volumes 尚无已填内容，请按最核心的原始载体修正 type 并自动选择 unit（"卷" / "话" / "章"），确保 unit、total 与 volumes 严格按同一单位填写，不要混用单行本卷数与连载话数；若实际已发布数量多于模板 volumes，请一并更新 total、status 并在 volumes 末尾连续补齐全部后续正篇条目（不要停在模板原有数量，也不要回复"如需后续请再发"）。同系列其他独立书名或不同载体的原作请逐部写入 relatedSources 数组（每项含 title、subSeries（子系列名，如 "正篇"/"外传"/"衍生"/"小说化"）、type、status、unit、total、note、links，短篇可附 volumes，长篇留空 volumes: [] 避免截断）。若为番剧且属于分割放送续播（如 Part 2 / 下半季等接续前作集号），请同步更新 startEp 为真实起始集号并对齐 episodes 的真实 epNo。数组中的每一条都必须逐项填写标题（name/title）、日期（date/airDate）与简洁中文简介（intro），条目较多时每条简介精简为 1 句即可。请优先直接生成并提供可下载的 .json 文件给我，不要在对话里直接输出大段 JSON 代码（若当前平台不支持生成文件附件，再退回仅返回一个合法的 json 代码块）。不要修改 _block、_patchToken、animeId、sourceId，以及已有项的 kind、volNo。`;
}

export async function queueAndOpenWebAiTemplate(params: {
  webAiUrl: string;
  fileName: string;
  targetTitle: string;
  payload: unknown;
}): Promise<{ ok: boolean; error?: string }> {
  const safeUrl = normalizeWebAiUrl(params.webAiUrl);
  if (!safeUrl) {
    return { ok: false, error: '请先填写有效的网页 AI 对话网址（需以 https:// 或 http:// 开头）' };
  }
  const invoke = getTauriInvoke();
  if (!invoke) {
    return { ok: false, error: '当前为网页版环境，仅桌面版 EXE 支持通过本地桥接发送到油猴脚本' };
  }
  let jsonText = '';
  try {
    jsonText = JSON.stringify(params.payload, null, 2);
  } catch {
    return { ok: false, error: '模板序列化失败' };
  }
  try {
    const job = (await invoke('cmd_queue_ai_patch_web_job', {
      fileName: params.fileName || 'ai_patch_template.json',
      targetTitle: params.targetTitle || '',
      prompt: buildWebAiPrompt(params.targetTitle),
      jsonText,
    })) as AiPatchWebBridgeJobInfo;
    if (!job || !job.port || !job.token || !job.jobId) {
      return { ok: false, error: '本地桥接服务未返回有效令牌' };
    }
    const bridgeParams = `atp_port=${encodeURIComponent(String(job.port))}&atp_tok=${encodeURIComponent(job.token)}&atp_job=${encodeURIComponent(job.jobId)}`;
    const destUrl = safeUrl.includes('#') ? `${safeUrl}&${bridgeParams}` : `${safeUrl}#${bridgeParams}`;
    await invoke('cmd_open_external_url', { url: destUrl });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function takePendingWebAiResults(): Promise<AiPatchWebBridgeResult[]> {
  const invoke = getTauriInvoke();
  if (!invoke) return [];
  try {
    const list = (await invoke('cmd_take_pending_ai_patch_results')) as AiPatchWebBridgeResult[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function listenWebAiBridgeResults(
  onResult: (item: AiPatchWebBridgeResult) => void
): () => void {
  let disposed = false;
  let unlistenFn: (() => void) | null = null;
  const win = window as unknown as {
    __TAURI__?: {
      event?: {
        listen?: (event: string, cb: (ev: { payload?: unknown }) => void) => Promise<() => void>;
      };
    };
  };
  const listenApi = win.__TAURI__?.event?.listen;
  if (listenApi) {
    void listenApi('ai-patch-bridge-result', (ev) => {
      if (disposed || !ev.payload || typeof ev.payload !== 'object') return;
      const p = ev.payload as Partial<AiPatchWebBridgeResult>;
      if (typeof p.content === 'string' && p.content.trim()) {
        onResult({
          jobId: typeof p.jobId === 'string' ? p.jobId : '',
          content: p.content,
          sourceUrl: typeof p.sourceUrl === 'string' ? p.sourceUrl : '',
          receivedMs: typeof p.receivedMs === 'number' ? p.receivedMs : Date.now(),
        });
      }
    })
      .then((unlisten) => {
        if (disposed) unlisten();
        else unlistenFn = unlisten;
      })
      .catch(() => {});
  }
  return () => {
    disposed = true;
    if (unlistenFn) {
      unlistenFn();
      unlistenFn = null;
    }
  };
}

export function generateAiPatchUserscript(extraWebAiUrl?: string): string {
  const matches = new Set<string>(DEFAULT_WEB_AI_MATCHES);
  const safeExtra = normalizeWebAiUrl(extraWebAiUrl || '');
  if (safeExtra) {
    try {
      const origin = new URL(safeExtra).origin;
      if (origin && origin !== 'null') {
        matches.add(`${origin}/*`);
      }
    } catch {
      // ignore invalid URL
    }
  }
  const matchLines = Array.from(matches)
    .map((m) => `// @match        ${m}`)
    .join('\n');

  return `// ==UserScript==
// @name         追番看板 AI 补全桥接助手
// @namespace    https://local.anime-tracker-pro/ai-bridge
// @version      1.0.2
// @description  自动把「追番养肥看板」导出的 JSON 模板挂载到网页端 AI 对话框，并在 AI 回复 JSON 后提供一键回传按钮
${matchLines}
// @connect      127.0.0.1
// @grant        GM_xmlhttpRequest
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const SESSION_KEY = 'atp_ai_bridge_session_v1';
  const LAST_SENT_KEY = 'atp_ai_bridge_last_sent_v1';
  const TOAST_ID = 'atp-ai-bridge-toast';
  let activeSession = loadSession();
  let handlingJobId = '';
  let lastSentCanonical = loadLastSent();

  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const obj = JSON.parse(raw);
      if (obj && obj.port && obj.tok) return obj;
    } catch (_) {}
    return null;
  }

  function saveSession(s) {
    activeSession = s;
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    } catch (_) {}
  }

  function loadLastSent() {
    try {
      return sessionStorage.getItem(LAST_SENT_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function saveLastSent(canonical) {
    lastSentCanonical = canonical || '';
    try {
      if (lastSentCanonical && lastSentCanonical.length <= 200000) {
        sessionStorage.setItem(LAST_SENT_KEY, lastSentCanonical);
      } else {
        sessionStorage.removeItem(LAST_SENT_KEY);
      }
    } catch (_) {}
  }

  function readBridgeHash() {
    const rawHash = location.hash.replace(/^#/, '');
    if (!rawHash || !rawHash.includes('atp_port=')) return null;
    const parts = rawHash.split('&');
    const kept = [];
    let port = 0;
    let tok = '';
    let job = '';
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part) continue;
      const eq = part.indexOf('=');
      if (eq === -1) {
        kept.push(part);
        continue;
      }
      const k = part.slice(0, eq);
      const v = part.slice(eq + 1);
      const safeDecode = (s) => {
        try {
          return decodeURIComponent(s || '');
        } catch (_) {
          return s || '';
        }
      };
      if (k === 'atp_port') {
        port = Number(safeDecode(v) || 0);
      } else if (k === 'atp_tok') {
        tok = safeDecode(v).trim();
      } else if (k === 'atp_job') {
        job = safeDecode(v).trim();
      } else {
        kept.push(part);
      }
    }
    if (!port || !tok || !job) return null;

    // Strip only bridge params from visible URL / history while keeping hash routes intact
    const rest = kept.join('&');
    const cleanUrl = location.pathname + location.search + (rest ? '#' + rest : '');
    try {
      history.replaceState(null, '', cleanUrl);
    } catch (_) {}

    return { port, tok, job };
  }

  function getOrCreateToast() {
    let box = document.getElementById(TOAST_ID);
    if (box) return box;
    box = document.createElement('div');
    box.id = TOAST_ID;
    box.style.cssText = [
      'position:fixed',
      'right:18px',
      'bottom:18px',
      'z-index:2147483647',
      'max-width:320px',
      'background:#18181b',
      'color:#fafafa',
      'border:1px solid #3f3f46',
      'border-radius:12px',
      'padding:10px 12px',
      'font:12px/1.5 system-ui,-apple-system,sans-serif',
      'box-shadow:0 12px 32px rgba(0,0,0,.28)',
      'display:flex',
      'flex-direction:column',
      'gap:8px',
    ].join(';');
    document.body.appendChild(box);
    return box;
  }

  function showToast(msg, actions, autoHideMs) {
    const box = getOrCreateToast();
    while (box.firstChild) box.removeChild(box.firstChild);

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:flex-start;justify-content:space-between;gap:8px;';
    const text = document.createElement('span');
    text.textContent = msg;
    row.appendChild(text);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.style.cssText = 'background:transparent;border:none;color:#a1a1aa;font-size:15px;cursor:pointer;padding:0 2px;line-height:1;';
    closeBtn.addEventListener('click', () => box.remove());
    row.appendChild(closeBtn);
    box.appendChild(row);

    if (Array.isArray(actions) && actions.length > 0) {
      const btnRow = document.createElement('div');
      btnRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';
      actions.forEach((act) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = act.label;
        b.style.cssText = 'background:#4f46e5;color:#fff;border:none;border-radius:7px;padding:4px 9px;font-size:11px;font-weight:600;cursor:pointer;';
        b.addEventListener('click', act.onClick);
        btnRow.appendChild(b);
      });
      box.appendChild(btnRow);
    }
    if (autoHideMs > 0) {
      setTimeout(() => {
        if (document.getElementById(TOAST_ID) === box && (!actions || actions.length === 0)) {
          box.remove();
        }
      }, autoHideMs);
    }
  }

  function downloadJsonFile(fileName, content) {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'ai_patch_template.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function findComposerInput() {
    const candidates = Array.from(
      document.querySelectorAll('textarea, [contenteditable="true"][role="textbox"], [contenteditable="true"]')
    );
    return (
      candidates.find((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 120 && rect.height >= 20 && !el.closest('#' + TOAST_ID);
      }) || null
    );
  }

  function insertTextIntoComposer(text) {
    const el = findComposerInput();
    if (!el) return false;
    el.focus();
    if (el.tagName === 'TEXTAREA') {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      if (setter) setter.call(el, text);
      else el.value = text;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    try {
      const ok = document.execCommand('insertText', false, text);
      if (ok) return true;
    } catch (_) {}
    el.textContent = text;
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    return true;
  }

  function isJsonCompatibleAccept(acc) {
    const a = String(acc || '').trim().toLowerCase();
    if (!a) return true;
    if (
      a.includes('json') ||
      a.includes('*/*') ||
      a.includes('text/') ||
      a.includes('.txt') ||
      a.includes('application/*') ||
      a.includes('application/octet-stream')
    ) {
      return true;
    }
    return false;
  }

  function findFileInput() {
    const inputs = Array.from(document.querySelectorAll('input[type="file"]')).filter(
      (inp) => !inp.disabled && isJsonCompatibleAccept(inp.getAttribute('accept'))
    );
    if (inputs.length === 0) return null;
    const explicitJson = inputs.find((inp) => {
      const acc = (inp.getAttribute('accept') || '').toLowerCase();
      return acc.includes('json') || acc.includes('*/*') || acc.includes('text/');
    });
    if (explicitJson) return explicitJson;
    // Prefer an input closest to the composer box
    const composer = findComposerInput();
    if (composer) {
      let cur = composer.parentElement;
      for (let depth = 0; depth < 6 && cur; depth++) {
        const inside = inputs.find((inp) => cur.contains(inp));
        if (inside) return inside;
        cur = cur.parentElement;
      }
    }
    return inputs[inputs.length - 1];
  }

  function buildTemplateFile(fileName, jsonText) {
    return new File([jsonText], fileName || 'ai_patch_template.json', {
      type: 'application/json',
    });
  }

  function tryAttachViaInput(fileName, jsonText) {
    const inp = findFileInput();
    if (!inp) return false;
    try {
      const dt = new DataTransfer();
      dt.items.add(buildTemplateFile(fileName, jsonText));
      inp.files = dt.files;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function tryAttachViaDrop(fileName, jsonText) {
    const composer = findComposerInput();
    if (!composer) return false;
    const target = composer.closest('form') || composer.parentElement || composer;
    try {
      const file = buildTemplateFile(fileName, jsonText);
      const dt = new DataTransfer();
      dt.items.add(file);
      target.dispatchEvent(new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer: dt }));
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function tryAttachViaPaste(fileName, jsonText) {
    const composer = findComposerInput();
    if (!composer) return false;
    try {
      const file = buildTemplateFile(fileName, jsonText);
      composer.focus();
      const pasteDt = new DataTransfer();
      pasteDt.items.add(file);
      const pasteEv = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: pasteDt,
      });
      composer.dispatchEvent(pasteEv);
      return true;
    } catch (_) {
      return false;
    }
  }

  function tryAttachDropThenPaste(fileName, jsonText, onDone) {
    if (tryAttachViaDrop(fileName, jsonText)) {
      setTimeout(() => {
        if (hasAttachmentChipVisible(fileName)) {
          onDone(true);
          return;
        }
        tryAttachViaPaste(fileName, jsonText);
        setTimeout(() => {
          onDone(hasAttachmentChipVisible(fileName));
        }, 1000);
      }, 900);
      return;
    }
    if (tryAttachViaPaste(fileName, jsonText)) {
      setTimeout(() => {
        onDone(hasAttachmentChipVisible(fileName));
      }, 1000);
      return;
    }
    onDone(false);
  }

  function hasAttachmentChipVisible(fileName) {
    const base = String(fileName || '').replace(/\\.json$/i, '');
    const snippet = base.slice(0, 6);
    if (!snippet) return false;
    const composer = findComposerInput();
    if (!composer) return false;
    let scope = composer.closest('form');
    if (!scope) {
      let cur = composer.parentElement;
      scope = cur;
      for (let i = 0; i < 5 && cur && cur !== document.body && cur.tagName !== 'MAIN'; i++) {
        scope = cur;
        cur = cur.parentElement;
      }
    }
    if (!scope) return false;
    const toastEl = document.getElementById(TOAST_ID);
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      if (composer && composer.contains(parent)) continue;
      if (toastEl && toastEl.contains(parent)) continue;
      if ((node.textContent || '').includes(snippet)) return true;
    }
    // Also check aria-label / title attributes on chips inside composer scope
    const labeled = scope.querySelectorAll('[aria-label], [title]');
    for (let i = 0; i < labeled.length; i++) {
      const el = labeled[i];
      if (composer && composer.contains(el)) continue;
      if (toastEl && toastEl.contains(el)) continue;
      const meta = (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '');
      if (meta.includes(snippet)) return true;
    }
    return false;
  }

  function tryFetchAndAttach(session) {
    if (!session || handlingJobId === session.job) return;
    handlingJobId = session.job;
    showToast('追番看板：正在拉取 JSON 补全模板...', [], 0);
    GM_xmlhttpRequest({
      method: 'GET',
      url: 'http://127.0.0.1:' + session.port + '/ai-patch/template?id=' + encodeURIComponent(session.job),
      headers: { 'X-Atp-Token': session.tok },
      timeout: 10000,
      onload: (resp) => {
        if (resp.status !== 200) {
          showToast('追番看板：模板拉取失败（可能已过期或软件已重启）', [], 5000);
          return;
        }
        let data;
        try {
          data = JSON.parse(resp.responseText);
        } catch (_) {
          showToast('追番看板：本地返回的模板格式异常', [], 5000);
          return;
        }
        const fileName = data.fileName || 'ai_patch_template.json';
        const prompt =
          data.prompt ||
          '请读取附件 JSON 中的 _guide 规则完整补全空缺字段，优先直接生成可下载的 .json 文件给我，不要在对话里输出大段代码（不支持生成文件时再仅返回一个合法 json 代码块）。';
        const jsonText = data.jsonText || '';
        if (!jsonText) return;
        try {
          saveLastSent(JSON.stringify(JSON.parse(jsonText)));
        } catch (_) {
          saveLastSent(jsonText.trim());
        }

        let attempts = 0;
        const maxAttempts = 12;
        let promptFilled = false;
        const showManualFallback = () => {
          showToast('未能自动确认 .json 附件已挂载，你可以：', [
            {
              label: '重试挂载',
              onClick: () => {
                if (tryAttachViaInput(fileName, jsonText)) {
                  setTimeout(() => {
                    if (hasAttachmentChipVisible(fileName)) {
                      showToast('已挂载 ' + fileName + '，核对后点击发送。', [], 5000);
                    } else {
                      tryAttachDropThenPaste(fileName, jsonText, (ok) => {
                        if (ok) showToast('已挂载 ' + fileName + '，核对后点击发送。', [], 5000);
                        else showManualFallback();
                      });
                    }
                  }, 1400);
                  return;
                }
                tryAttachDropThenPaste(fileName, jsonText, (ok) => {
                  if (ok) showToast('已挂载 ' + fileName + '，核对后点击发送。', [], 5000);
                  else showManualFallback();
                });
              },
            },
            {
              label: '填入 JSON 文本',
              onClick: () => {
                const combined = prompt + '\\n\\n\`\`\`json\\n' + jsonText + '\\n\`\`\`';
                if (insertTextIntoComposer(combined)) {
                  showToast('已将模板填入输入框，请核对后发送。', [], 4000);
                } else {
                  navigator.clipboard?.writeText(combined).catch(() => {});
                  showToast('已复制到剪贴板，请直接 Ctrl+V 粘贴。', [], 4000);
                }
              },
            },
            {
              label: '下载 .json',
              onClick: () => downloadJsonFile(fileName, jsonText),
            },
          ], 0);
        };

        const fillPromptOnce = () => {
          if (promptFilled) return;
          if (insertTextIntoComposer(prompt)) promptFilled = true;
        };

        const tryOnce = () => {
          attempts += 1;
          const viaInput = tryAttachViaInput(fileName, jsonText);
          if (viaInput) {
            fillPromptOnce();
            setTimeout(() => {
              if (hasAttachmentChipVisible(fileName)) {
                showToast('已挂载 ' + fileName + '，核对后点击发送。', [], 6000);
              } else {
                // Input existed but site ignored it -> try drop, then paste only if still missing
                tryAttachDropThenPaste(fileName, jsonText, (ok) => {
                  if (ok) {
                    showToast('已挂载 ' + fileName + '，核对后点击发送。', [], 6000);
                  } else {
                    showManualFallback();
                  }
                });
              }
            }, 1500);
            return;
          }
          if (attempts === 4) {
            // Try drop/paste halfway through in case the page hides <input type="file"> until menu open
            tryAttachDropThenPaste(fileName, jsonText, (ok) => {
              if (ok) {
                fillPromptOnce();
                showToast('已挂载 ' + fileName + '，核对后点击发送。', [], 6000);
              } else {
                tryOnce();
              }
            });
            return;
          }
          if (attempts < maxAttempts) {
            setTimeout(tryOnce, 700);
            return;
          }
          fillPromptOnce();
          showManualFallback();
        };
        tryOnce();
      },
      onerror: () => {
        showToast('无法连接追番看板本地桥接，请确认软件处于打开状态且油猴已允许访问 127.0.0.1。', [], 6000);
      },
    });
  }

  function sendResultToApp(content, btn) {
    if (!activeSession) {
      showToast('未找到当前会话的软件桥接信息，请从软件重新打开网页 AI。', [], 4500);
      return;
    }
    const prevText = btn.textContent;
    btn.textContent = '回传中...';
    btn.disabled = true;
    GM_xmlhttpRequest({
      method: 'POST',
      url: 'http://127.0.0.1:' + activeSession.port + '/ai-patch/result',
      headers: {
        'Content-Type': 'application/json',
        'X-Atp-Token': activeSession.tok,
      },
      data: JSON.stringify({
        jobId: activeSession.job || '',
        content: content,
        sourceUrl: location.href,
      }),
      timeout: 12000,
      onload: (resp) => {
        if (resp.status >= 200 && resp.status < 300) {
          btn.textContent = '已回传到软件';
          showToast('已回传到追番看板预览条，切回软件核对即可导入。', [], 4500);
        } else {
          btn.textContent = prevText;
          btn.disabled = false;
          showToast('回传失败（状态 ' + resp.status + '），请确认软件未重启。', [], 4500);
        }
      },
      onerror: () => {
        btn.textContent = prevText;
        btn.disabled = false;
        showToast('无法连接追番看板，请确认软件仍在运行。', [], 4500);
      },
    });
  }

  function extractPatchJson(rawText) {
    const s = String(rawText || '').trim();
    if (!s || (!s.includes('anime_patch') && !s.includes('series_source_patch'))) return null;
    try {
      const obj = JSON.parse(s);
      if (obj && (obj._block === 'anime_patch' || obj._block === 'series_source_patch')) {
        if (lastSentCanonical && JSON.stringify(obj) === lastSentCanonical) return null;
        return s;
      }
    } catch (_) {
      const first = s.indexOf('{');
      const last = s.lastIndexOf('}');
      if (first !== -1 && last > first) {
        const sliced = s.slice(first, last + 1);
        try {
          const obj = JSON.parse(sliced);
          if (obj && (obj._block === 'anime_patch' || obj._block === 'series_source_patch')) {
            if (lastSentCanonical && JSON.stringify(obj) === lastSentCanonical) return null;
            return sliced;
          }
        } catch (_) {}
      }
    }
    return null;
  }

  function scanCodeBlocks() {
    if (!activeSession) return;
    const blocks = document.querySelectorAll('pre');
    blocks.forEach((pre) => {
      if (pre.dataset.atpBridgeScanned === '1') return;
      if (pre.closest('[contenteditable="true"], textarea')) return;
      const codeEl = pre.querySelector('code') || pre;
      const validJson = extractPatchJson(codeEl.textContent || '');
      if (!validJson) return;
      pre.dataset.atpBridgeScanned = '1';

      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;justify-content:flex-end;margin:4px 0;';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = '回传到追番看板';
      btn.style.cssText = 'background:#059669;color:#fff;border:none;border-radius:7px;padding:4px 10px;font:600 11px/1.4 system-ui,sans-serif;cursor:pointer;';
      btn.addEventListener('click', () => sendResultToApp(validJson, btn));
      bar.appendChild(btn);
      if (pre.parentNode) {
        pre.parentNode.insertBefore(bar, pre);
      }
    });
  }

  function initBridge() {
    const fromHash = readBridgeHash();
    if (fromHash) {
      saveSession(fromHash);
      tryFetchAndAttach(fromHash);
    }
    let scanTimer = null;
    const scheduleScan = () => {
      if (scanTimer) clearTimeout(scanTimer);
      scanTimer = setTimeout(() => {
        scanTimer = null;
        scanCodeBlocks();
      }, 650);
    };
    const obs = new MutationObserver(scheduleScan);
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    scheduleScan();
  }

  window.addEventListener('hashchange', () => {
    const fromHash = readBridgeHash();
    if (fromHash) {
      saveSession(fromHash);
      tryFetchAndAttach(fromHash);
    }
  });

  initBridge();
})();
`;
}

export function downloadUserscriptFile(extraWebAiUrl?: string): void {
  const code = generateAiPatchUserscript(extraWebAiUrl);
  const blob = new Blob([code], { type: 'text/javascript;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'anime_tracker_ai_bridge.user.js';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
