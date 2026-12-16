import {existsSync, readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import vm from 'node:vm';
import type {Browser, BrowserContext, Page} from 'playwright-core';
import {resolveVaultPath, saveBufferToVault, type VaultFileRecord} from './file-vault';

export interface BrowserSessionView {
  sessionId: string;
  url: string;
  title: string;
  screenshotBase64: string;
  canGoBack: boolean;
  canGoForward: boolean;
  consoleLogs: string[];
  downloads: VaultFileRecord[];
  statusMessage?: string;
}

export interface ElementInspectResult {
  tagName: string;
  text: string;
  href: string | null;
  src: string | null;
  isInput: boolean;
  isFileInput: boolean;
  selectorHint: string;
}

interface ActiveSession {
  id: string;
  context: BrowserContext;
  page: Page;
  history: string[];
  historyIndex: number;
  consoleLogs: string[];
  downloads: VaultFileRecord[];
  lastActivity: number;
}

const MAX_SESSIONS = 6;
const CHROMIUM_CANDIDATES = [
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
];

let sharedBrowser: Browser | null = null;
let browserLaunchPromise: Promise<Browser> | null = null;
const sessions = new Map<string, ActiveSession>();

export function validatePublicUrl(rawUrl: string): {ok: true; url: string} | {ok: false; reason: string} {
  let parsed: URL;
  try {
    const trimmed = rawUrl.trim();
    const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
    const normalized = hasScheme ? trimmed : `https://${trimmed}`;
    parsed = new URL(normalized);
  } catch {
    return {ok: false, reason: 'Invalid URL format'};
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {ok: false, reason: 'Only http and https URLs are permitted'};
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal' ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    return {ok: false, reason: 'Private, loopback, and metadata addresses are blocked'};
  }

  return {ok: true, url: parsed.toString()};
}

async function getBrowser(): Promise<Browser> {
  if (sharedBrowser && sharedBrowser.isConnected()) {
    return sharedBrowser;
  }
  if (browserLaunchPromise) {
    return browserLaunchPromise;
  }

  browserLaunchPromise = (async () => {
    const {chromium} = await import('playwright-core');
    const executablePath = CHROMIUM_CANDIDATES.find((candidate) => existsSync(candidate));
    const browser = await chromium.launch({
      ...(executablePath ? {executablePath} : {}),
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ],
    });
    sharedBrowser = browser;
    browser.on('disconnected', () => {
      sharedBrowser = null;
      browserLaunchPromise = null;
      sessions.clear();
    });
    return browser;
  })();

  return browserLaunchPromise;
}

async function evictOldestIfFull(): Promise<void> {
  if (sessions.size < MAX_SESSIONS) return;
  let oldestId: string | null = null;
  let oldestTs = Infinity;
  for (const [id, sess] of sessions.entries()) {
    if (sess.lastActivity < oldestTs) {
      oldestTs = sess.lastActivity;
      oldestId = id;
    }
  }
  if (oldestId) {
    await closeBrowserSession(oldestId);
  }
}

async function captureFrame(session: ActiveSession, statusMessage?: string): Promise<BrowserSessionView> {
  session.lastActivity = Date.now();
  let screenshotBase64 = '';
  try {
    const buf = await session.page.screenshot({type: 'jpeg', quality: 72, timeout: 6000});
    screenshotBase64 = buf.toString('base64');
  } catch {
    screenshotBase64 = '';
  }

  let title = 'Mahigo Playwright Chromium';
  try {
    title = (await session.page.title()) || session.page.url();
  } catch {
    title = session.page.url();
  }

  return {
    sessionId: session.id,
    url: session.page.url(),
    title,
    screenshotBase64,
    canGoBack: session.historyIndex > 0,
    canGoForward: session.historyIndex < session.history.length - 1,
    consoleLogs: session.consoleLogs.slice(-20),
    downloads: session.downloads.splice(0, session.downloads.length),
    ...(statusMessage ? {statusMessage} : {}),
  };
}

export async function createBrowserSession(
  rawUrl: string,
  appName = 'Playwright Browser',
): Promise<BrowserSessionView> {
  const checked = validatePublicUrl(rawUrl);
  if (!checked.ok) {
    throw new Error(checked.reason);
  }

  await evictOldestIfFull();
  const browser = await getBrowser();
  const context = await browser.newContext({
    viewport: {width: 1200, height: 740},
    acceptDownloads: true,
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 MahigoDynamiOS/1.0',
  });
  const page = await context.newPage();
  const sessionId = `pw_${randomUUID().replace(/-/g, '').slice(0, 16)}`;

  const active: ActiveSession = {
    id: sessionId,
    context,
    page,
    history: [checked.url],
    historyIndex: 0,
    consoleLogs: [`[Playwright] Session ${sessionId} initialized for ${appName}`],
    downloads: [],
    lastActivity: Date.now(),
  };

  page.on('console', (msg) => {
    active.consoleLogs.push(`[${msg.type()}] ${msg.text().slice(0, 180)}`);
    if (active.consoleLogs.length > 50) active.consoleLogs.shift();
  });

  page.on('download', async (download) => {
    try {
      const suggested = download.suggestedFilename() || 'download.bin';
      const tmpPath = await download.path();
      if (tmpPath && existsSync(tmpPath)) {
        const buffer = readFileSync(tmpPath);
        const record = saveBufferToVault({
          name: suggested,
          mimeType: 'application/octet-stream',
          folder: 'Downloads',
          sourceApp: appName,
          buffer,
        });
        active.downloads.push(record);
        active.consoleLogs.push(`[Download -> File Manager] Saved ${record.name} (${record.size} B)`);
      }
    } catch (err) {
      active.consoleLogs.push(`[Download Error] ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  sessions.set(sessionId, active);

  let statusMessage: string | undefined;
  try {
    await page.goto(checked.url, {waitUntil: 'domcontentloaded', timeout: 12000});
    await page.waitForTimeout(450);
  } catch (err) {
    statusMessage = err instanceof Error ? err.message : 'Navigation timed out';
    active.consoleLogs.push(`[Nav Notice] ${statusMessage}`);
  }

  return captureFrame(active, statusMessage);
}

export async function getBrowserFrame(sessionId: string): Promise<BrowserSessionView> {
  const session = sessions.get(sessionId);
  if (!session) throw new Error('Browser session expired or not found');
  return captureFrame(session);
}

export async function performBrowserAction(
  sessionId: string,
  action: {
    type:
      | 'click'
      | 'move'
      | 'wheel'
      | 'type'
      | 'key'
      | 'navigate'
      | 'back'
      | 'forward'
      | 'reload'
      | 'upload'
      | 'save-page-html'
      | 'save-page-screenshot'
      | 'save-page-pdf';
    x?: number;
    y?: number;
    button?: 'left' | 'right' | 'middle';
    clickCount?: number;
    deltaX?: number;
    deltaY?: number;
    text?: string;
    submit?: boolean;
    key?: string;
    url?: string;
    serverFileId?: string;
    appName?: string;
  },
): Promise<{view: BrowserSessionView; savedFile?: VaultFileRecord}> {
  const session = sessions.get(sessionId);
  if (!session) throw new Error('Browser session expired or not found');
  session.lastActivity = Date.now();
  const {page} = session;
  let savedFile: VaultFileRecord | undefined;
  let statusMessage: string | undefined;

  switch (action.type) {
    case 'click': {
      const x = Math.max(0, Math.min(1200, Number(action.x) || 0));
      const y = Math.max(0, Math.min(740, Number(action.y) || 0));
      await page.mouse.click(x, y, {
        button: action.button || 'left',
        clickCount: action.clickCount === 2 ? 2 : 1,
      });
      await page.waitForTimeout(220);
      break;
    }
    case 'move': {
      const x = Math.max(0, Math.min(1200, Number(action.x) || 0));
      const y = Math.max(0, Math.min(740, Number(action.y) || 0));
      await page.mouse.move(x, y);
      break;
    }
    case 'wheel': {
      await page.mouse.wheel(Number(action.deltaX) || 0, Number(action.deltaY) || 240);
      await page.waitForTimeout(160);
      break;
    }
    case 'type': {
      if (action.text) {
        await page.keyboard.type(String(action.text).slice(0, 2000), {delay: 12});
      }
      if (action.submit) {
        await page.keyboard.press('Enter');
        await page.waitForTimeout(300);
      }
      break;
    }
    case 'key': {
      if (action.key) {
        await page.keyboard.press(String(action.key).slice(0, 40));
        await page.waitForTimeout(150);
      }
      break;
    }
    case 'navigate': {
      if (!action.url) throw new Error('URL is required');
      const checked = validatePublicUrl(action.url);
      if (!checked.ok) throw new Error(checked.reason);
      try {
        await page.goto(checked.url, {waitUntil: 'domcontentloaded', timeout: 12000});
        session.history = session.history.slice(0, session.historyIndex + 1);
        session.history.push(checked.url);
        session.historyIndex = session.history.length - 1;
        await page.waitForTimeout(350);
      } catch (err) {
        statusMessage = err instanceof Error ? err.message : 'Navigation failed';
      }
      break;
    }
    case 'back': {
      if (session.historyIndex > 0) {
        session.historyIndex--;
        await page.goBack({waitUntil: 'domcontentloaded', timeout: 8000}).catch(() => undefined);
      }
      break;
    }
    case 'forward': {
      if (session.historyIndex < session.history.length - 1) {
        session.historyIndex++;
        await page.goForward({waitUntil: 'domcontentloaded', timeout: 8000}).catch(() => undefined);
      }
      break;
    }
    case 'reload': {
      await page.reload({waitUntil: 'domcontentloaded', timeout: 10000}).catch(() => undefined);
      break;
    }
    case 'upload': {
      if (!action.serverFileId) throw new Error('serverFileId required');
      const resolvedPath = resolveVaultPath(action.serverFileId);
      if (!resolvedPath || !existsSync(resolvedPath)) {
        throw new Error('File not found in vault');
      }
      const fileInputs = page.locator('input[type="file"]');
      const count = await fileInputs.count();
      if (count > 0) {
        await fileInputs.first().setInputFiles(resolvedPath);
        statusMessage = `Uploaded file into page input[type="file"]`;
        session.consoleLogs.push(`[Playwright Upload] Attached file to page`);
      } else {
        statusMessage = 'No <input type="file"> element detected on current page';
      }
      break;
    }
    case 'save-page-html': {
      const html = await page.content();
      const host = new URL(page.url()).hostname.replace(/[^a-zA-Z0-9.-]/g, '_');
      savedFile = saveBufferToVault({
        name: `${host}_capture.html`,
        mimeType: 'text/html',
        folder: 'Browser Captures',
        sourceApp: action.appName || 'Playwright Browser',
        buffer: Buffer.from(html, 'utf8'),
      });
      statusMessage = `Saved HTML snapshot to File Manager (${savedFile.name})`;
      break;
    }
    case 'save-page-screenshot': {
      const png = await page.screenshot({type: 'png', fullPage: true});
      const host = new URL(page.url()).hostname.replace(/[^a-zA-Z0-9.-]/g, '_');
      savedFile = saveBufferToVault({
        name: `${host}_screen.png`,
        mimeType: 'image/png',
        folder: 'Browser Captures',
        sourceApp: action.appName || 'Playwright Browser',
        buffer: png,
      });
      statusMessage = `Saved full-page PNG to File Manager (${savedFile.name})`;
      break;
    }
    case 'save-page-pdf': {
      const pdf = await page.pdf({format: 'A4', printBackground: true});
      const host = new URL(page.url()).hostname.replace(/[^a-zA-Z0-9.-]/g, '_');
      savedFile = saveBufferToVault({
        name: `${host}_document.pdf`,
        mimeType: 'application/pdf',
        folder: 'Downloads',
        sourceApp: action.appName || 'Playwright Browser',
        buffer: pdf,
      });
      statusMessage = `Saved PDF to File Manager (${savedFile.name})`;
      break;
    }
  }

  const view = await captureFrame(session, statusMessage);
  return {view, savedFile};
}

export async function inspectElementAt(
  sessionId: string,
  x: number,
  y: number,
): Promise<ElementInspectResult> {
  const session = sessions.get(sessionId);
  if (!session) throw new Error('Browser session expired or not found');

  return session.page.evaluate(
    ([px, py]) => {
      const el = document.elementFromPoint(px, py);
      if (!el) {
        return {
          tagName: 'DOCUMENT',
          text: document.title || '',
          href: null,
          src: null,
          isInput: false,
          isFileInput: false,
          selectorHint: 'body',
        };
      }
      const anchor = el.closest('a');
      const img = el.closest('img');
      const input = el.closest('input, textarea') as HTMLInputElement | null;
      const id = el.id ? `#${el.id}` : '';
      const cls =
        typeof el.className === 'string' && el.className.trim()
          ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.')
          : '';
      return {
        tagName: el.tagName,
        text: (el.textContent || '').trim().slice(0, 120),
        href: anchor?.href || null,
        src: img?.src || null,
        isInput: Boolean(input) || (el as HTMLElement).isContentEditable,
        isFileInput: input?.type === 'file',
        selectorHint: `${el.tagName.toLowerCase()}${id}${cls}`,
      };
    },
    [Math.max(0, Math.min(1200, x)), Math.max(0, Math.min(740, y))],
  );
}

export async function runPlaywrightAutomation(
  sessionId: string,
  scriptCode: string,
  appName = 'Playwright Automation',
): Promise<{
  logs: string[];
  result: unknown;
  savedFiles: VaultFileRecord[];
  view: BrowserSessionView;
}> {
  const session = sessions.get(sessionId);
  if (!session) throw new Error('Browser session expired or not found');
  const {page} = session;
  const logs: string[] = [];
  const savedFiles: VaultFileRecord[] = [];

  const pwApi = {
    log: (...args: unknown[]) => {
      logs.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
    },
    goto: async (url: string) => {
      const checked = validatePublicUrl(url);
      if (!checked.ok) throw new Error(checked.reason);
      await page.goto(checked.url, {waitUntil: 'domcontentloaded', timeout: 12000});
      logs.push(`Navigated -> ${checked.url}`);
    },
    click: async (selector: string) => {
      await page.locator(String(selector)).first().click({timeout: 5000});
      logs.push(`Clicked -> ${selector}`);
    },
    fill: async (selector: string, text: string) => {
      await page.locator(String(selector)).first().fill(String(text), {timeout: 5000});
      logs.push(`Filled -> ${selector}`);
    },
    press: async (key: string) => {
      await page.keyboard.press(String(key));
      logs.push(`Pressed -> ${key}`);
    },
    wait: async (ms: number) => {
      const clamped = Math.max(0, Math.min(3000, Number(ms) || 250));
      await page.waitForTimeout(clamped);
    },
    title: async () => page.title(),
    url: () => page.url(),
    extractText: async (selector = 'body') => {
      const txt = await page.locator(String(selector)).first().innerText({timeout: 4000});
      return txt.slice(0, 8000);
    },
    extractLinks: async () => {
      return page.evaluate(() =>
        Array.from(document.querySelectorAll('a[href]'))
          .slice(0, 40)
          .map((a) => ({
            text: (a.textContent || '').trim().slice(0, 80),
            href: (a as HTMLAnchorElement).href,
          })),
      );
    },
    screenshot: async (filename = 'automation_capture.png') => {
      const png = await page.screenshot({type: 'png'});
      const rec = saveBufferToVault({
        name: filename.endsWith('.png') ? filename : `${filename}.png`,
        mimeType: 'image/png',
        folder: 'Browser Captures',
        sourceApp: appName,
        buffer: png,
      });
      savedFiles.push(rec);
      logs.push(`Saved screenshot -> ${rec.name}`);
      return rec.name;
    },
    saveToFileManager: async (filename: string, content: string, mimeType = 'text/plain') => {
      const text = typeof content === 'string' ? content : JSON.stringify(content, null, 2);
      const rec = saveBufferToVault({
        name: filename,
        mimeType,
        folder: 'Downloads',
        sourceApp: appName,
        buffer: Buffer.from(text.slice(0, 200000), 'utf8'),
      });
      savedFiles.push(rec);
      logs.push(`Saved file -> ${rec.name} (${rec.size} B)`);
      return rec;
    },
  };

  const sandbox = {
    pw: pwApi,
    console: {log: pwApi.log},
    JSON,
    Math,
    Date,
    Array,
    Object,
    String,
    Number,
    Boolean,
  };

  const wrapped = `(async () => {\n${scriptCode}\n})()`;
  const context = vm.createContext(sandbox);
  const compiled = new vm.Script(wrapped);
  const promise = compiled.runInContext(context, {timeout: 2000}) as Promise<unknown>;
  const result = await Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Automation timed out (10s limit)')), 10000)),
  ]);

  const view = await captureFrame(session, `Automation completed (${logs.length} steps)`);
  return {logs, result, savedFiles, view};
}

export async function closeBrowserSession(sessionId: string): Promise<void> {
  const session = sessions.get(sessionId);
  if (!session) return;
  sessions.delete(sessionId);
  await session.context.close().catch(() => undefined);
}
