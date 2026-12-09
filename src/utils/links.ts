import type { LinkItem, OpenerConfig } from '../types';

export const LOCAL_OPEN_KEY = 'anime_tracker_local_open_mode';
export const OPENER_KEY = 'anime_tracker_local_opener_cfg';

export const NOVEL_EXTS = ['epub', 'mobi', 'azw', 'azw3', 'txt', 'pdf', 'fb2', 'djvu', 'umd', 'kfx'];
export const COMIC_EXTS = ['cbz', 'cbr', 'cb7', 'cbt', 'zip', 'rar', '7z'];

export function safeGetLS(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetLS(key: string, val: string): boolean {
  try {
    localStorage.setItem(key, val);
    return true;
  } catch {
    return false;
  }
}

export function loadOpenerConfig(): OpenerConfig {
  try {
    return Object.assign(
      { novel: 'open', comic: 'open', archiveExe: '', novelExe: '', comicExe: '' },
      JSON.parse(safeGetLS(OPENER_KEY) || '{}')
    );
  } catch {
    return { novel: 'open', comic: 'open', archiveExe: '', novelExe: '', comicExe: '' };
  }
}

export function isLocalPath(url?: string): boolean {
  const u = String(url || '').trim();
  return /^file:\/\//i.test(u) || /^[a-zA-Z]:[\\/]/.test(u) || /^\\\\/.test(u) || /^\//.test(u) || /^~\//.test(u);
}

export function safeHref(url?: string): string {
  const u = String(url || '').trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u) || /^file:\/\//i.test(u)) return u;
  if (/^[a-zA-Z]:[\\/]/.test(u)) return 'file:///' + encodeURI(u.replace(/\\/g, '/'));
  if (/^\\\\/.test(u)) return 'file:' + encodeURI(u.replace(/\\/g, '/'));
  if (/^\//.test(u)) return 'file://' + encodeURI(u);
  if (/^~\//.test(u)) return '';
  return `https://${u}`;
}

export function normalizeLinkList(obj?: { links?: LinkItem[]; url?: string } | null): LinkItem[] {
  const out: LinkItem[] = [];
  if (obj && Array.isArray(obj.links)) {
    obj.links.forEach((l) => {
      const url = String((l && l.url) || '').trim();
      if (url) out.push({ label: String(l.label || '').trim(), url });
    });
  }
  const legacy = String((obj && obj.url) || '').trim();
  if (legacy && !out.some((l) => l.url === legacy)) out.unshift({ label: '', url: legacy });
  return out;
}

export function toLocalPathForShell(url: string): string {
  let u = String(url || '').trim();
  if (/^file:\/\//i.test(u)) {
    u = decodeURI(u.replace(/^file:\/\/\/?/i, ''));
    if (/^[a-zA-Z]:/.test(u)) u = u.replace(/\//g, '\\');
    else if (!u.startsWith('/')) u = '\\\\' + u.replace(/\//g, '\\');
  }
  return u;
}

export function encodeShellHex(path: string): string {
  let out = '';
  for (let i = 0; i < path.length; i++) {
    out += path.charCodeAt(i).toString(16).padStart(4, '0');
  }
  return out;
}

export function localFileKind(url: string): { kind: 'novel' | 'comic' | 'folder' | 'other'; ext: string } {
  const p = toLocalPathForShell(url).replace(/[\\/]+$/, '');
  const m = p.match(/\.([a-z0-9]{1,5})$/i);
  if (!m) return { kind: 'folder', ext: '' };
  const ext = m[1].toLowerCase();
  if (NOVEL_EXTS.includes(ext)) return { kind: 'novel', ext };
  if (COMIC_EXTS.includes(ext)) return { kind: 'comic', ext };
  return { kind: 'other', ext };
}

export function buildProtocolHref(action: string, path: string, exe = ''): string {
  let href = `animeshelf:${action}/${encodeShellHex(path)}`;
  if (exe) href += `/${encodeShellHex(exe)}`;
  return href;
}

export function resolveOpenAction(
  url: string,
  openerCfg: OpenerConfig
): { action: string; path: string; exe?: string; desc: string } {
  const path = toLocalPathForShell(url);
  const { kind } = localFileKind(url);
  if (kind === 'novel') {
    if (openerCfg.novel === 'custom' && openerCfg.novelExe) {
      return { action: 'with', path, exe: openerCfg.novelExe, desc: '指定小说阅读程序' };
    }
    if (openerCfg.novel === 'openas') return { action: 'openas', path, desc: '打开方式' };
    return { action: 'open', path, desc: '默认电子书阅读器' };
  }
  if (kind === 'comic') {
    if (openerCfg.comic === 'archive' && openerCfg.archiveExe) {
      return { action: 'with', path, exe: openerCfg.archiveExe, desc: '解压程序' };
    }
    if (openerCfg.comic === 'custom' && openerCfg.comicExe) {
      return { action: 'with', path, exe: openerCfg.comicExe, desc: '指定漫画阅读程序' };
    }
    if (openerCfg.comic === 'openas') return { action: 'openas', path, desc: '打开方式' };
    return { action: 'open', path, desc: '默认漫画阅读器 / 解压程序' };
  }
  if (kind === 'folder') return { action: 'open', path, desc: '资源管理器' };
  return { action: 'open', path, desc: '默认程序' };
}

export function getTauriInvoke(): ((cmd: string, args?: Record<string, unknown>) => Promise<unknown>) | null {
  const win = window as unknown as { __TAURI__?: { core?: { invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown> } } };
  if (win.__TAURI__?.core?.invoke) return win.__TAURI__.core.invoke;
  return null;
}

export const PLAYER_WINDOW_MODE_KEY = 'anime_tracker_player_window_mode';
export const BROWSER_PLAYER_CFG_KEY = 'anime_tracker_browser_player_cfg';
export type PlayerWindowMode = 'native_window' | 'browser_app' | 'modal_iframe';

export interface DetectedBrowser {
  id: string;
  name: string;
  exePath: string;
  supportsAppMode: boolean;
}

export interface BrowserPlayerConfig {
  browserId: string;
  browserName: string;
  browserExe: string;
  appMode: boolean;
  isolateCleanProfile: boolean;
}

export function getPlayerWindowMode(): PlayerWindowMode {
  const v = safeGetLS(PLAYER_WINDOW_MODE_KEY);
  if (v === 'modal_iframe') return 'modal_iframe';
  if (v === 'browser_app') return 'browser_app';
  return 'native_window';
}

export function setPlayerWindowMode(mode: PlayerWindowMode): void {
  safeSetLS(PLAYER_WINDOW_MODE_KEY, mode);
}

export function getBrowserPlayerConfig(): BrowserPlayerConfig {
  try {
    const parsed = JSON.parse(safeGetLS(BROWSER_PLAYER_CFG_KEY) || '{}') as Partial<BrowserPlayerConfig>;
    return {
      browserId: String(parsed.browserId || 'auto'),
      browserName: String(parsed.browserName || '自动优先 Brave / Edge'),
      browserExe: String(parsed.browserExe || ''),
      appMode: parsed.appMode !== false,
      isolateCleanProfile: Boolean(parsed.isolateCleanProfile),
    };
  } catch {
    return {
      browserId: 'auto',
      browserName: '自动优先 Brave / Edge',
      browserExe: '',
      appMode: true,
      isolateCleanProfile: false,
    };
  }
}

export function setBrowserPlayerConfig(cfg: BrowserPlayerConfig): void {
  safeSetLS(BROWSER_PLAYER_CFG_KEY, JSON.stringify(cfg));
}

export async function openTauriPlayerWindow(
  url: string,
  title: string,
  onToast?: (msg: string) => void,
  incognito = false
): Promise<boolean> {
  const invoke = getTauriInvoke();
  const href = safeHref(url);
  if (!invoke || !href) return false;
  try {
    await invoke('cmd_open_player_window', { url: href, title, incognito });
    return true;
  } catch (err) {
    onToast?.(`打开内置播放窗失败：${String(err)}`);
    return false;
  }
}

export interface MangaCleanWindowCollectPayload {
  url: string;
  title: string;
  author?: string;
  coverUrl?: string;
  coverDataUrl?: string;
  description?: string;
  siteName?: string;
  tags?: string[];
  statusLabel?: string;
}

export async function openTauriMangaCleanWindow(
  url: string,
  title: string,
  onToast?: (msg: string) => void
): Promise<boolean> {
  const invoke = getTauriInvoke();
  const href = safeHref(url);
  if (!invoke || !href) return false;
  try {
    await invoke('cmd_open_manga_clean_window', { url: href, title });
    return true;
  } catch (err) {
    onToast?.(`打开纯漫画纯净窗口失败：${String(err)}`);
    return false;
  }
}

export function subscribeMangaCleanWindowCollect(
  onCollect: (payload: MangaCleanWindowCollectPayload) => void | Promise<void>
): () => void {
  const invoke = getTauriInvoke();
  if (!invoke) return () => {};

  let disposed = false;
  let draining = false;

  const drainPending = async () => {
    if (disposed || draining) return;
    draining = true;
    try {
      const pending = (await invoke('cmd_take_pending_manga_clean_collects')) as MangaCleanWindowCollectPayload[];
      if (!disposed && Array.isArray(pending) && pending.length > 0) {
        for (const item of pending) {
          if (item && item.url) {
            await onCollect(item);
          }
        }
      }
    } catch {
      // ignore invoke error when not in tauri
    } finally {
      draining = false;
    }
  };

  void drainPending();

  const onFocus = () => {
    void drainPending();
  };
  window.addEventListener('focus', onFocus);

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
    void listenApi('manga-clean-window-collect', () => {
      void drainPending();
    })
      .then((unlisten) => {
        if (disposed) {
          unlisten();
        } else {
          unlistenFn = unlisten;
        }
      })
      .catch(() => {});
  }

  return () => {
    disposed = true;
    window.removeEventListener('focus', onFocus);
    if (unlistenFn) {
      try {
        unlistenFn();
      } catch {
        // ignore
      }
    }
  };
}

export interface MangaCollectBridgeInfo {
  mode: 'tauri' | 'web';
  endpoint: string;
  token: string;
  port?: number;
}

export async function getMangaCollectBridgeInfo(): Promise<MangaCollectBridgeInfo> {
  const invoke = getTauriInvoke();
  if (invoke) {
    const info = (await invoke('cmd_get_manga_collect_bridge_info')) as {
      port: number;
      token: string;
      endpoint: string;
    };
    return {
      mode: 'tauri',
      port: info.port,
      token: info.token,
      endpoint: info.endpoint,
    };
  }
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return {
    mode: 'web',
    endpoint: `${origin}/api/manga-collect-bridge`,
    token: '',
  };
}

export function subscribeWebMangaCollectBridge(
  onCollect: (payload: MangaCleanWindowCollectPayload) => void | Promise<void>
): () => void {
  if (getTauriInvoke()) return () => {};

  let disposed = false;
  let polling = false;

  const drain = async () => {
    if (disposed || polling) return;
    polling = true;
    try {
      const res = await fetch('/api/manga-collect-bridge/pending', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; items?: MangaCleanWindowCollectPayload[] };
      if (!disposed && data?.ok && Array.isArray(data.items) && data.items.length > 0) {
        for (const item of data.items) {
          if (item && item.url) {
            await onCollect(item);
          }
        }
      }
    } catch {
      // ignore transient network errors
    } finally {
      polling = false;
    }
  };

  void drain();
  const timer = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void drain();
    }
  }, 2200);

  const onFocus = () => {
    void drain();
  };
  const onVis = () => {
    if (document.visibilityState === 'visible') void drain();
  };
  window.addEventListener('focus', onFocus);
  document.addEventListener('visibilitychange', onVis);

  return () => {
    disposed = true;
    window.clearInterval(timer);
    window.removeEventListener('focus', onFocus);
    document.removeEventListener('visibilitychange', onVis);
  };
}

export async function openTauriBrowserWindow(
  url: string,
  onToast?: (msg: string) => void,
  overrideCfg?: Partial<BrowserPlayerConfig>,
  actionVerb = '播放'
): Promise<boolean> {
  const invoke = getTauriInvoke();
  const href = safeHref(url);
  if (!invoke || !href) return false;
  try {
    const saved = getBrowserPlayerConfig();
    let browserExe = (overrideCfg?.browserExe ?? saved.browserExe).trim();
    let browserName = overrideCfg?.browserName ?? saved.browserName;
    const appMode = overrideCfg?.appMode ?? saved.appMode;
    const isolateCleanProfile = overrideCfg?.isolateCleanProfile ?? saved.isolateCleanProfile;

    if (!browserExe) {
      const detected = (await invoke('cmd_detect_browsers')) as DetectedBrowser[];
      if (Array.isArray(detected) && detected.length > 0) {
        const preferred =
          detected.find((b) => b.id === 'brave') ||
          detected.find((b) => b.id === 'edge') ||
          detected[0];
        browserExe = preferred.exePath;
        browserName = preferred.name;
      }
    }

    await invoke('cmd_open_in_browser', {
      url: href,
      browserExe,
      appMode,
      isolateCleanProfile,
    });
    if (browserExe) {
      const modeLabel = appMode
        ? isolateCleanProfile
          ? ' (独立隔离纯净窗)'
          : ' (纯净窗 · 保留插件与登录态)'
        : isolateCleanProfile
          ? ' (独立配置标签窗)'
          : '';
      onToast?.(`已用 ${browserName}${modeLabel} 打开${actionVerb}`);
    }
    return true;
  } catch (err) {
    onToast?.(`启动指定浏览器失败：${String(err)}`);
    return false;
  }
}

export function launchProtocol(href: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.click();
}

export function openExternalOrLocalLink(
  url: string,
  localOpenMode: string,
  openerCfg: OpenerConfig,
  onToast: (msg: string) => void
): void {
  const invoke = getTauriInvoke();
  if (isLocalPath(url)) {
    const path = toLocalPathForShell(url);
    if (invoke) {
      const r = resolveOpenAction(url, openerCfg);
      invoke('cmd_open_local_target', { path: r.path, action: r.action, exe: r.exe || '' }).catch((err) => {
        onToast(`打开本地文件失败：${String(err)}`);
      });
      return;
    }
    if (localOpenMode === 'app') {
      const r = resolveOpenAction(url, openerCfg);
      launchProtocol(buildProtocolHref(r.action, r.path, r.exe));
      onToast(`正在用${r.desc}打开：${path}`);
    } else {
      try {
        if (navigator.clipboard) navigator.clipboard.writeText(path).catch(() => {});
      } catch {
        // ignore clipboard error
      }
      onToast(`已复制本地路径：${path}`);
    }
  } else {
    const href = safeHref(url);
    if (!href) return;
    if (invoke) {
      invoke('cmd_open_external_url', { url: href }).catch(() => {});
    } else {
      const a = document.createElement('a');
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  }
}

export function openLocalWithAction(
  url: string,
  action: 'open' | 'archive' | 'openas' | 'reveal' | 'copy',
  openerCfg: OpenerConfig,
  onToast: (msg: string) => void
): void {
  const path = toLocalPathForShell(url);
  if (action === 'copy') {
    try {
      if (navigator.clipboard) navigator.clipboard.writeText(path).catch(() => {});
    } catch {
      // ignore
    }
    onToast(`已复制路径：${path}`);
    return;
  }
  let rustAct: string = action;
  let exe = '';
  if (action === 'archive') {
    exe = openerCfg.archiveExe;
    rustAct = 'with';
    if (!exe) {
      onToast('请先在「本地阅读设置」填写解压程序路径');
      return;
    }
  }
  const invoke = getTauriInvoke();
  if (invoke) {
    invoke('cmd_open_local_target', { path, action: rustAct, exe }).catch((err) => {
      onToast(`操作失败：${String(err)}`);
    });
    return;
  }
  launchProtocol(buildProtocolHref(rustAct, path, exe));
  const names: Record<string, string> = {
    open: '默认程序',
    openas: '打开方式',
    reveal: '资源管理器',
    with: '解压程序',
  };
  onToast(`正在用${names[rustAct] || '默认程序'}打开：${path}`);
}

export function buildHelperInstallCmd(): string {
  const vbs = [
    'Set a = WScript.Arguments',
    'If a.Count = 0 Then WScript.Quit',
    'u = a(0)',
    'k = InStr(u, ":")',
    'If k = 0 Then WScript.Quit',
    'rest = Mid(u, k + 1)',
    'parts = Split(rest, "/")',
    'If UBound(parts) < 1 Then WScript.Quit',
    'act = LCase(parts(0))',
    'p = HexDec(parts(1))',
    'exe = ""',
    'If UBound(parts) >= 2 Then exe = HexDec(parts(2))',
    'Set fso = CreateObject("Scripting.FileSystemObject")',
    'Set sh = CreateObject("Shell.Application")',
    'If Not (fso.FileExists(p) Or fso.FolderExists(p)) Then',
    'MsgBox "File or folder not found:" & vbCrLf & p, 48, "AnimeShelf"',
    'WScript.Quit',
    'End If',
    'Select Case act',
    'Case "openas"',
    'CreateObject("WScript.Shell").Run "rundll32.exe shell32.dll,OpenAs_RunDLL " & Chr(34) & p & Chr(34), 1, False',
    'Case "reveal"',
    'CreateObject("WScript.Shell").Run "explorer.exe /select," & Chr(34) & p & Chr(34), 1, False',
    'Case "with"',
    'If exe <> "" And fso.FileExists(exe) Then',
    'sh.ShellExecute exe, Chr(34) & p & Chr(34), "", "open", 1',
    'Else',
    'MsgBox "Program not found:" & vbCrLf & exe, 48, "AnimeShelf"',
    'End If',
    'Case Else',
    'sh.ShellExecute p, "", "", "open", 1',
    'End Select',
    'Function HexDec(h)',
    'Dim r, i',
    'r = ""',
    'For i = 1 To Len(h) Step 4',
    'r = r & ChrW(CLng("&H" & Mid(h, i, 4)))',
    'Next',
    'HexDec = r',
    'End Function',
  ];
  const esc = (s: string) =>
    s.replace(/\^/g, '^^').replace(/&/g, '^&').replace(/</g, '^<').replace(/>/g, '^>').replace(/\|/g, '^|').replace(/%/g, '%%');
  const lines = [
    '@echo off',
    'chcp 65001 >nul',
    'set "D=%APPDATA%\\AnimeShelf"',
    'if not exist "%D%" mkdir "%D%"',
    'type nul > "%D%\\open.vbs"',
    ...vbs.map((l) => `echo ${esc(l)}>> "%D%\\open.vbs"`),
    'reg add "HKCU\\Software\\Classes\\animeshelf" /ve /d "URL:AnimeShelf Local Open" /f >nul',
    'reg add "HKCU\\Software\\Classes\\animeshelf" /v "URL Protocol" /d "" /f >nul',
    'reg add "HKCU\\Software\\Classes\\animeshelf\\shell\\open\\command" /ve /d "wscript.exe \\"%D%\\open.vbs\\" \\"%%1\\"" /f >nul',
    'echo.',
    'echo [OK] AnimeShelf local opener installed: %D%\\open.vbs',
    'echo You can now click local paths in the dashboard.',
    'pause',
  ];
  return lines.join('\r\n') + '\r\n';
}

export function buildHelperUninstallCmd(): string {
  return [
    '@echo off',
    'reg delete "HKCU\\Software\\Classes\\animeshelf" /f >nul 2>nul',
    'del /q "%APPDATA%\\AnimeShelf\\open.vbs" >nul 2>nul',
    'rmdir "%APPDATA%\\AnimeShelf" >nul 2>nul',
    'echo [OK] AnimeShelf local opener removed.',
    'pause',
  ].join('\r\n') + '\r\n';
}

export function downloadBlobFile(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadTextFile(filename: string, text: string, mime = 'application/octet-stream'): void {
  const blob = new Blob([text], { type: mime });
  downloadBlobFile(filename, blob);
}

export function buildCleanWindowUserscript(): string {
  return `// ==UserScript==
// @name         追番看板纯净窗防跳出助手
// @namespace    anime-tracker-pro
// @version      1.1.0
// @description  使用主浏览器（保留全部插件与登录态）以 --app 纯净窗打开网页时，将外跳链接留在当前纯净窗内打开，不影响普通标签页与内嵌播放器。
// @match        http://*/*
// @match        https://*/*
// @run-at       document-start
// @noframes
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window !== window.top) return;
  if (window.__atpMainProfileAppGuard) return;

  var looksChromeless = false;
  try {
    looksChromeless = Boolean(
      window.toolbar &&
      window.toolbar.visible === false &&
      window.locationbar &&
      window.locationbar.visible === false &&
      window.menubar &&
      window.menubar.visible === false
    );
  } catch (_) {}
  if (!looksChromeless) return;

  window.__atpMainProfileAppGuard = true;

  var verifiedState = null;
  var origOpen = window.open;
  function isAppWinActive() {
    if (verifiedState === false) return false;
    return true;
  }

  window.addEventListener('__atp_app_win_state', function (ev) {
    if (ev && ev.detail && typeof ev.detail.isApp === 'boolean') {
      verifiedState = ev.detail.isApp;
      if (verifiedState === false && origOpen) {
        try {
          window.open = origOpen;
        } catch (_) {}
      }
    }
  });

  function navSelf(rawUrl) {
    if (!rawUrl) return;
    try {
      var abs = new URL(String(rawUrl), location.href).href;
      if (!/^https?:\\/\\//i.test(abs)) return;
      var a = document.createElement('a');
      a.href = abs;
      a.target = '_self';
      a.rel = 'opener';
      a.style.display = 'none';
      if (document.body || document.documentElement) {
        (document.body || document.documentElement).appendChild(a);
        a.click();
        a.remove();
        return;
      }
      location.assign(abs);
    } catch (_) {}
  }

  try {
    window.open = function (url, target, features) {
      if (!isAppWinActive()) {
        return origOpen.apply(window, arguments);
      }
      var feat = features ? String(features) : '';
      if (/\\b(width|height|left|top|popup)\\s*=/i.test(feat)) {
        return origOpen.apply(window, arguments);
      }
      var s = url ? String(url).trim() : '';
      if (!s || s.toLowerCase() === 'about:blank' || /^javascript:/i.test(s)) {
        return origOpen.apply(window, arguments);
      }
      navSelf(s);
      return window;
    };
  } catch (_) {}

  function resolveBaseTarget() {
    var b = document.querySelector('base[target]');
    return b ? (b.getAttribute('target') || '').trim().toLowerCase() : '';
  }

  document.addEventListener('click', function (e) {
    if (!isAppWinActive()) return;
    var rawTarget = (e.composedPath && e.composedPath()[0]) || e.target;
    if (!rawTarget || !rawTarget.closest) return;
    var anchor = rawTarget.closest('a');
    if (!anchor) return;
    var tgt = (anchor.getAttribute('target') || resolveBaseTarget() || '').trim().toLowerCase();
    if (tgt && tgt !== '_self' && tgt !== '_top' && tgt !== '_parent') {
      anchor.setAttribute('target', '_self');
    }
  }, true);

  document.addEventListener('auxclick', function (e) {
    if (!isAppWinActive() || e.button !== 1) return;
    var rawTarget = (e.composedPath && e.composedPath()[0]) || e.target;
    if (!rawTarget || !rawTarget.closest) return;
    var anchor = rawTarget.closest('a');
    if (anchor && anchor.href && /^https?:/i.test(anchor.href)) {
      e.preventDefault();
      anchor.setAttribute('target', '_self');
      navSelf(anchor.href);
    }
  }, true);

  document.addEventListener('submit', function (e) {
    if (!isAppWinActive()) return;
    var form = e.target;
    if (form && form.tagName === 'FORM') {
      var tgt = (form.getAttribute('target') || resolveBaseTarget() || '').trim().toLowerCase();
      if (tgt && tgt !== '_self' && tgt !== '_top' && tgt !== '_parent') {
        form.setAttribute('target', '_self');
      }
    }
  }, true);
})();
`;
}

export function buildMangaCollectUserscript(opts: {
  endpoint: string;
  token?: string;
  fallbackEndpoint?: string;
  siteHosts?: string[];
}): string {
  const primaryEndpoint = String(opts.endpoint || 'http://127.0.0.1:28467/collect').trim();
  const fallbackEndpoint = String(opts.fallbackEndpoint || '').trim();
  const token = String(opts.token || '').trim();
  const siteHosts = Array.from(
    new Set(
      (opts.siteHosts || [])
        .map((h) => String(h || '').trim().toLowerCase().replace(/^www\./, ''))
        .filter(Boolean)
    )
  );

  return `// ==UserScript==
// @name         追番看板·纯漫画一键收录助手
// @namespace    anime-tracker-pro
// @version      1.0.0
// @description  使用主浏览器（保留全部插件与登录态）浏览漫画网站时，在纯净窗与常用漫画站右下角显示「一键收录到纯漫画」悬浮栏，也可通过油猴扩展菜单随时触发收录。
// @match        http://*/*
// @match        https://*/*
// @run-at       document-idle
// @noframes
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @connect      127.0.0.1
// @connect      localhost
// @connect      *
// ==/UserScript==

(function () {
  'use strict';
  if (window !== window.top) return;
  if (window.__atpMangaCollectUserscriptInstalled) return;
  window.__atpMangaCollectUserscriptInstalled = true;

  var PRIMARY_ENDPOINT = ${JSON.stringify(primaryEndpoint)};
  var FALLBACK_ENDPOINT = ${JSON.stringify(fallbackEndpoint)};
  var BRIDGE_TOKEN = ${JSON.stringify(token)};
  var SITE_HOSTS = ${JSON.stringify(siteHosts)};

  var looksChromeless = false;
  try {
    looksChromeless = Boolean(
      window.toolbar &&
      window.toolbar.visible === false &&
      window.locationbar &&
      window.locationbar.visible === false &&
      window.menubar &&
      window.menubar.visible === false
    );
  } catch (_) {}

  function matchesSavedMangaSite() {
    try {
      var curHost = location.hostname.toLowerCase().replace(/^www\\./, '');
      if (!curHost) return false;
      for (var i = 0; i < SITE_HOSTS.length; i++) {
        var h = SITE_HOSTS[i];
        if (!h) continue;
        if (curHost === h || curHost.endsWith('.' + h)) return true;
      }
    } catch (_) {}
    return false;
  }

  function cleanText(s) {
    return String(s || '').replace(/\\s+/g, ' ').trim();
  }

  function metaContent(sel) {
    var el = document.querySelector(sel);
    return el ? cleanText(el.getAttribute('content') || '') : '';
  }

  function pickTitle() {
    var h1Selectors = [
      '#gn',
      '#gj',
      'h1[class*="title"]',
      'h1[class*="name"]',
      '[class*="comic-title"]',
      '[class*="manga-title"]',
      '[class*="book-title"]',
      '[class*="detail-title"]',
      'main h1',
      'h1'
    ];
    for (var i = 0; i < h1Selectors.length; i++) {
      var el = document.querySelector(h1Selectors[i]);
      if (el) {
        var t = cleanText(el.textContent);
        if (t && t.length >= 2 && t.length <= 180) return t;
      }
    }
    var og = metaContent('meta[property="og:title"]');
    if (og && og.length >= 2) return og.slice(0, 180);
    return cleanText(document.title).slice(0, 180);
  }

  function pickAuthor() {
    var ehArtist = document.querySelector('#taglist a[id^="ta_artist:"], #taglist a[id^="ta_group:"], a[href*="/tag/artist:"]');
    if (ehArtist) {
      var ehTxt = cleanText(ehArtist.textContent);
      if (ehTxt && ehTxt.length <= 80) return ehTxt;
    }
    var metaA = metaContent('meta[name="author"]') || metaContent('meta[property="article:author"]');
    if (metaA && metaA.length <= 80) return metaA;
    var selectors = [
      '[class*="author"] a',
      '[class*="author"]',
      '[class*="artist"] a',
      '[class*="creator"] a',
      '[data-author]'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el) {
        var txt = cleanText(el.textContent).replace(/^(作者|Author|Artist|原作者|画师)[：:\\s]*/i, '');
        if (txt && txt.length >= 1 && txt.length <= 60) return txt;
      }
    }
    return '';
  }

  function isBadCoverSig(src, cls, alt) {
    var sig = (src + ' ' + cls + ' ' + alt).toLowerCase();
    return /avatar|logo|icon|favicon|spinner|loading|placeholder|1x1|pixel|emoji|badge|banner|ad[_-]|\\.svg(\\?|$)/.test(sig);
  }

  function drawImgToWebpDataUrl(img) {
    try {
      var nw = img.naturalWidth || img.width || 0;
      var nh = img.naturalHeight || img.height || 0;
      if (nw <= 0 || nh <= 0) return '';
      var maxW = 280;
      var maxH = 400;
      var scale = Math.min(maxW / nw, maxH / nh, 1);
      var cw = Math.max(1, Math.round(nw * scale));
      var ch = Math.max(1, Math.round(nh * scale));
      var canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      var ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.drawImage(img, 0, 0, cw, ch);
      var encoded = canvas.toDataURL('image/webp', 0.78);
      if (encoded && encoded.length <= 180000) return encoded;
      var smaller = canvas.toDataURL('image/jpeg', 0.65);
      return smaller && smaller.length <= 180000 ? smaller : '';
    } catch (_) {
      return '';
    }
  }

  function fetchCoverViaGm(url) {
    return new Promise(function (resolve) {
      if (!url || !/^https?:\\/\\//i.test(url) || typeof GM_xmlhttpRequest !== 'function') {
        resolve('');
        return;
      }
      try {
        GM_xmlhttpRequest({
          method: 'GET',
          url: url,
          responseType: 'blob',
          timeout: 8000,
          headers: { Referer: location.href },
          onload: function (res) {
            try {
              if (!res.response || res.status < 200 || res.status >= 400) {
                resolve('');
                return;
              }
              var objUrl = URL.createObjectURL(res.response);
              var tmpImg = new Image();
              tmpImg.onload = function () {
                var dataUrl = drawImgToWebpDataUrl(tmpImg);
                URL.revokeObjectURL(objUrl);
                resolve(dataUrl);
              };
              tmpImg.onerror = function () {
                URL.revokeObjectURL(objUrl);
                resolve('');
              };
              tmpImg.src = objUrl;
            } catch (_) {
              resolve('');
            }
          },
          onerror: function () { resolve(''); },
          ontimeout: function () { resolve(''); }
        });
      } catch (_) {
        resolve('');
      }
    });
  }

  function pickCoverCandidate() {
    var bestEl = null;
    var bestUrl = '';
    var ogImg = metaContent('meta[property="og:image"]') || metaContent('meta[name="twitter:image"]');
    var coverSelectors = [
      '#gd1 img',
      '#cover img',
      'img[class*="cover"]',
      '[class*="cover"] img',
      '[class*="poster"] img',
      '[class*="thumb"] img',
      '[class*="detail"] img',
      '[class*="info"] img',
      'main img',
      'img'
    ];
    var bestScore = -1;
    for (var i = 0; i < coverSelectors.length; i++) {
      var list = document.querySelectorAll(coverSelectors[i]);
      for (var j = 0; j < list.length && j < 40; j++) {
        var img = list[j];
        var src = img.currentSrc || img.getAttribute('data-src') || img.getAttribute('data-original') || img.getAttribute('src') || '';
        if (!src || /^data:image\\/svg/i.test(src)) continue;
        if (isBadCoverSig(src, img.className || '', img.alt || '')) continue;
        var w = img.naturalWidth || img.clientWidth || 0;
        var h = img.naturalHeight || img.clientHeight || 0;
        if (w < 80 || h < 100) continue;
        var rect = img.getBoundingClientRect();
        if (rect.width < 60 || rect.height < 80) continue;
        var bonus = i < 5 ? 50000 : 0;
        var portraitBonus = h >= w ? 20000 : 0;
        var score = bonus + portraitBonus + Math.min(w * h, 400000);
        if (score > bestScore) {
          bestScore = score;
          bestEl = img;
          bestUrl = src;
        }
      }
      if (bestEl && i < 5) break;
    }

    var finalUrl = ogImg || bestUrl;
    if (finalUrl && !/^https?:\\/\\//i.test(finalUrl) && !/^data:/i.test(finalUrl)) {
      try { finalUrl = new URL(finalUrl, location.href).href; } catch (_) {}
    }

    var inlineDataUrl = bestEl ? drawImgToWebpDataUrl(bestEl) : '';
    return { coverUrl: finalUrl || '', coverDataUrl: inlineDataUrl };
  }

  function pickTags() {
    var out = [];
    var seen = {};
    var els = document.querySelectorAll('#taglist a, [class*="tag"] a, .tags a, .tag, a[rel="tag"], [class*="genre"] a, [class*="category"] a');
    for (var i = 0; i < els.length && out.length < 8; i++) {
      var t = cleanText(els[i].textContent).replace(/^#/, '');
      if (t && t.length >= 1 && t.length <= 28 && !seen[t] && !/更多|全部|首页|登录|注册/.test(t)) {
        seen[t] = true;
        out.push(t);
      }
    }
    return out;
  }

  function pickStatusLabel() {
    var nodes = document.querySelectorAll('[class*="status"], [class*="state"], .badge, .label');
    for (var i = 0; i < nodes.length && i < 20; i++) {
      var txt = cleanText(nodes[i].textContent);
      if (!txt || txt.length > 24) continue;
      if (/已完结|完结|completed/i.test(txt)) return '已完结';
      if (/连载|更新中|ongoing/i.test(txt)) return '连载中';
    }
    return '';
  }

  async function buildPayload() {
    var canEl = document.querySelector('link[rel="canonical"]');
    var canHref = canEl ? cleanText(canEl.getAttribute('href') || '') : '';
    var pageUrl = location.href;
    if (canHref) {
      try {
        var absCan = new URL(canHref, location.href).href;
        if (/^https?:\\/\\//i.test(absCan)) pageUrl = absCan;
      } catch (_) {}
    }
    var cover = pickCoverCandidate();
    if (!cover.coverDataUrl && cover.coverUrl) {
      cover.coverDataUrl = await fetchCoverViaGm(cover.coverUrl);
    }
    var desc = metaContent('meta[property="og:description"]') || metaContent('meta[name="description"]');
    if (!desc) {
      var dEl = document.querySelector('[class*="intro"], [class*="desc"], [class*="summary"]');
      if (dEl) desc = cleanText(dEl.textContent).slice(0, 400);
    }
    return {
      url: pageUrl,
      title: pickTitle(),
      author: pickAuthor(),
      coverUrl: cover.coverUrl,
      coverDataUrl: cover.coverDataUrl,
      description: desc.slice(0, 400),
      siteName: metaContent('meta[property="og:site_name"]') || location.hostname.replace(/^www\\./i, ''),
      tags: pickTags(),
      statusLabel: pickStatusLabel()
    };
  }

  function postToEndpoint(endpoint, payload) {
    return new Promise(function (resolve, reject) {
      if (!endpoint) {
        reject(new Error('未配置接收地址'));
        return;
      }
      var headers = { 'Content-Type': 'application/json' };
      if (BRIDGE_TOKEN) headers['X-Atp-Token'] = BRIDGE_TOKEN;
      var body = JSON.stringify(payload);

      if (typeof GM_xmlhttpRequest === 'function') {
        GM_xmlhttpRequest({
          method: 'POST',
          url: endpoint,
          headers: headers,
          data: body,
          timeout: 8000,
          onload: function (res) {
            if (res.status >= 200 && res.status < 300) {
              resolve(true);
            } else {
              reject(new Error('HTTP ' + res.status));
            }
          },
          onerror: function () { reject(new Error('无法连接看板本地服务')); },
          ontimeout: function () { reject(new Error('请求超时')); }
        });
      } else {
        fetch(endpoint, { method: 'POST', headers: headers, body: body })
          .then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            resolve(true);
          })
          .catch(reject);
      }
    });
  }

  function showToastNotice(msg, isError) {
    var el = document.createElement('div');
    el.textContent = msg;
    el.style.cssText =
      'position:fixed;right:16px;bottom:68px;z-index:2147483647;padding:8px 14px;border-radius:10px;font-size:12px;font-weight:600;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,0.28);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:' +
      (isError ? '#e11d48' : '#059669') +
      ';';
    (document.body || document.documentElement).appendChild(el);
    setTimeout(function () { try { el.remove(); } catch (_) {} }, 3200);
  }

  var collecting = false;
  async function triggerCollect(btnEl) {
    if (collecting) return;
    collecting = true;
    var origText = btnEl ? btnEl.textContent : '';
    var origBg = btnEl ? btnEl.style.background : '';
    if (btnEl) {
      btnEl.textContent = '正在抓取封面与信息…';
      btnEl.style.opacity = '0.85';
    }
    try {
      var payload = await buildPayload();
      try {
        await postToEndpoint(PRIMARY_ENDPOINT, payload);
      } catch (err1) {
        if (FALLBACK_ENDPOINT && FALLBACK_ENDPOINT !== PRIMARY_ENDPOINT) {
          await postToEndpoint(FALLBACK_ENDPOINT, payload);
        } else {
          throw err1;
        }
      }
      if (btnEl) {
        btnEl.textContent = '✓ 已收录到纯漫画';
        btnEl.style.background = 'linear-gradient(135deg,#10b981,#059669)';
        btnEl.style.opacity = '1';
      }
      showToastNotice('已收录《' + (payload.title || '漫画') + '》到纯漫画板块', false);
      setTimeout(function () {
        if (btnEl) {
          btnEl.textContent = origText || '★ 一键收录到纯漫画';
          btnEl.style.background = origBg || 'linear-gradient(135deg,#ec4899,#f43f5e)';
        }
      }, 2400);
    } catch (err) {
      if (btnEl) {
        btnEl.textContent = '✕ 收录失败，请确认看板已打开';
        btnEl.style.background = 'linear-gradient(135deg,#e11d48,#be123c)';
        btnEl.style.opacity = '1';
        setTimeout(function () {
          btnEl.textContent = origText || '★ 一键收录到纯漫画';
          btnEl.style.background = origBg || 'linear-gradient(135deg,#ec4899,#f43f5e)';
        }, 2800);
      }
      showToastNotice('收录失败：请确认追番看板软件正在运行 (' + (err && err.message ? err.message : '连接失败') + ')', true);
    } finally {
      collecting = false;
    }
  }

  var activeCollectBtn = null;

  if (typeof GM_registerMenuCommand === 'function') {
    GM_registerMenuCommand('★ 一键收录当前漫画到纯漫画板块', function () {
      void triggerCollect(activeCollectBtn);
    });
  }

  function mountToolbar() {
    if (!looksChromeless && !matchesSavedMangaSite()) return;
    if (document.getElementById('__atp_manga_main_host')) return;
    var rootHost = document.createElement('div');
    rootHost.id = '__atp_manga_main_host';
    rootHost.style.cssText = 'position:fixed!important;right:16px!important;bottom:16px!important;z-index:2147483647!important;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif!important;';
    var shadow = rootHost.attachShadow ? rootHost.attachShadow({ mode: 'open' }) : rootHost;

    var collapsed = !looksChromeless;
    var wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:14px;background:rgba(24,24,27,0.92);backdrop-filter:blur(10px);box-shadow:0 8px 28px rgba(0,0,0,0.35);border:1px solid rgba(255,255,255,0.14);color:#fff;font-size:12px;';

    function mkIconBtn(label, title, onClick) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.title = title;
      btn.style.cssText = 'width:28px;height:28px;border-radius:8px;border:1px solid rgba(255,255,255,0.12);background:rgba(255,255,255,0.08);color:#e4e4e7;cursor:pointer;font-size:13px;display:inline-flex;align-items:center;justify-content:center;padding:0;line-height:1;';
      btn.onmouseenter = function () { btn.style.background = 'rgba(255,255,255,0.18)'; };
      btn.onmouseleave = function () { btn.style.background = 'rgba(255,255,255,0.08)'; };
      btn.onclick = onClick;
      return btn;
    }

    var backBtn = mkIconBtn('←', '后退上一页', function () { history.back(); });
    var fwdBtn = mkIconBtn('→', '前进下一页', function () { history.forward(); });
    var refBtn = mkIconBtn('↻', '刷新页面', function () { location.reload(); });

    var collectBtn = document.createElement('button');
    collectBtn.id = '__atp_manga_collect_btn';
    collectBtn.type = 'button';
    collectBtn.textContent = '★ 一键收录到纯漫画';
    collectBtn.style.cssText = 'height:28px;padding:0 12px;border-radius:8px;border:none;background:linear-gradient(135deg,#ec4899,#f43f5e);color:#fff;font-weight:600;font-size:12px;cursor:pointer;white-space:nowrap;box-shadow:0 2px 10px rgba(236,72,153,0.4);';
    collectBtn.onclick = function () {
      void triggerCollect(collectBtn);
    };
    activeCollectBtn = collectBtn;

    var toggleBtn = mkIconBtn('—', '收起浮窗', function () {
      collapsed = !collapsed;
      syncCollapsed();
    });

    function syncCollapsed() {
      if (collapsed) {
        backBtn.style.display = 'none';
        fwdBtn.style.display = 'none';
        refBtn.style.display = 'none';
        collectBtn.style.display = looksChromeless ? 'none' : 'inline-flex';
        toggleBtn.textContent = looksChromeless ? '★ 收录' : '◀';
        toggleBtn.style.width = looksChromeless ? 'auto' : '26px';
        toggleBtn.style.padding = looksChromeless ? '0 10px' : '0';
        toggleBtn.title = '展开工具栏';
      } else {
        backBtn.style.display = 'inline-flex';
        fwdBtn.style.display = 'inline-flex';
        refBtn.style.display = 'inline-flex';
        collectBtn.style.display = 'inline-flex';
        toggleBtn.textContent = '—';
        toggleBtn.style.width = '28px';
        toggleBtn.style.padding = '0';
        toggleBtn.title = '收起浮窗';
      }
    }

    syncCollapsed();
    wrap.appendChild(backBtn);
    wrap.appendChild(fwdBtn);
    wrap.appendChild(refBtn);
    wrap.appendChild(collectBtn);
    wrap.appendChild(toggleBtn);
    shadow.appendChild(wrap);
    (document.body || document.documentElement).appendChild(rootHost);
  }

  mountToolbar();
  setInterval(mountToolbar, 1800);
})();
`;
}


