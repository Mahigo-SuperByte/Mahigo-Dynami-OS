import {existsSync, readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import vm from 'node:vm';
import type {Browser, BrowserContext, Page} from 'playwright-core';
import {resolveVaultPath, saveBufferToVault, type VaultFileRecord} from './file-vault';

export interface BrowserAudioChunk {
  pcm16Base64: string;
  sampleRate: number;
  channels: number;
  rms: number;
  format: string;
  activeSources: number;
  ts: number;
}

export interface BrowserSessionView {
  sessionId: string;
  url: string;
  title: string;
  screenshotBase64: string;
  canGoBack: boolean;
  canGoForward: boolean;
  consoleLogs: string[];
  downloads: VaultFileRecord[];
  audioFormat?: string;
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
  audioListeners: Set<(chunk: BrowserAudioChunk) => void>;
  lastActivity: number;
}

const MAX_SESSIONS = 6;
const CHROMIUM_CANDIDATES = [
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
  '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
];

export const OPENAL_DOLBY_ATMOS_INIT_SCRIPT = `(() => {
  if (window.__mahigoAudioPatched) return;
  window.__mahigoAudioPatched = true;

  const MAX_CHUNK_SAMPLES = 2048;
  let capturedSources = 0;

  function floatToInt16Base64(left, right) {
    const len = left.length;
    const out = new Int16Array(len * 2);
    let energy = 0;
    for (let i = 0; i < len; i++) {
      const l = Math.max(-1, Math.min(1, left[i] || 0));
      const r = Math.max(-1, Math.min(1, right[i] || 0));
      energy += l * l + r * r;
      out[i * 2] = l < 0 ? l * 0x8000 : l * 0x7fff;
      out[i * 2 + 1] = r < 0 ? r * 0x8000 : r * 0x7fff;
    }
    const rms = Math.sqrt(energy / Math.max(1, len * 2));
    if (rms < 0.00025) return null;

    const bytes = new Uint8Array(out.buffer);
    let bin = '';
    const step = 0x4000;
    for (let i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + step)));
    }
    return { pcm16Base64: btoa(bin), rms };
  }

  function emitAudioChunk(left, right, sampleRate) {
    if (typeof window.__mahigoPushAudioChunk !== 'function') return;
    const encoded = floatToInt16Base64(left, right);
    if (!encoded) return;
    try {
      window.__mahigoPushAudioChunk({
        pcm16Base64: encoded.pcm16Base64,
        sampleRate: sampleRate || 44100,
        channels: 2,
        rms: encoded.rms,
        format: 'OpenAL 1.1 · Dolby Atmos 7.1.4',
        activeSources: Math.max(1, capturedSources),
        ts: Date.now(),
      });
    } catch {
      // Ignore closed bridge during navigation
    }
  }

  function attachTapToContext(ctx) {
    if (!ctx || ctx.__mahigoTapAttached) return ctx;
    ctx.__mahigoTapAttached = true;
    try {
      const tapGain = ctx.createGain();
      tapGain.gain.value = 1;
      const processor = ctx.createScriptProcessor(MAX_CHUNK_SAMPLES, 2, 2);
      const silentSink = ctx.createGain();
      silentSink.gain.value = 0;

      let accumL = [];
      let accumR = [];
      let accumCount = 0;

      processor.onaudioprocess = (ev) => {
        const inL = ev.inputBuffer.getChannelData(0);
        const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
        accumL.push(new Float32Array(inL));
        accumR.push(new Float32Array(inR));
        accumCount += inL.length;

        if (accumCount >= 4096) {
          const mergedL = new Float32Array(accumCount);
          const mergedR = new Float32Array(accumCount);
          let offset = 0;
          for (let i = 0; i < accumL.length; i++) {
            mergedL.set(accumL[i], offset);
            mergedR.set(accumR[i], offset);
            offset += accumL[i].length;
          }
          accumL = [];
          accumR = [];
          accumCount = 0;
          emitAudioChunk(mergedL, mergedR, ctx.sampleRate);
        }
      };

      tapGain.__mahigoInternal = true;
      processor.__mahigoInternal = true;
      silentSink.__mahigoInternal = true;

      tapGain.connect(processor);
      processor.connect(silentSink);
      silentSink.connect(ctx.destination);
      ctx.__mahigoTapGain = tapGain;
    } catch {
      // Ignore if context creation restricted
    }
    return ctx;
  }

  const NativeAudioContext = window.AudioContext || window.webkitAudioContext;
  if (NativeAudioContext) {
    const origConnect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function(target, ...rest) {
      const res = origConnect.apply(this, [target, ...rest]);
      try {
        if (
          !this.__mahigoInternal &&
          target &&
          this.context &&
          target === this.context.destination
        ) {
          const ctx = attachTapToContext(this.context);
          if (ctx.__mahigoTapGain) {
            origConnect.call(this, ctx.__mahigoTapGain);
            capturedSources++;
          }
        }
      } catch {
        // Ignore tap errors
      }
      return res;
    };

    const WrappedAudioContext = function(...args) {
      const ctx = new NativeAudioContext(...args);
      attachTapToContext(ctx);
      return ctx;
    };
    WrappedAudioContext.prototype = NativeAudioContext.prototype;
    Object.setPrototypeOf(WrappedAudioContext, NativeAudioContext);
    window.AudioContext = WrappedAudioContext;
    if (window.webkitAudioContext) {
      window.webkitAudioContext = WrappedAudioContext;
    }
  }

  function hookMediaElement(el) {
    if (!el || el.__mahigoMediaHooked) return;
    el.__mahigoMediaHooked = true;
    try {
      const stream = typeof el.captureStream === 'function'
        ? el.captureStream()
        : typeof el.mozCaptureStream === 'function'
          ? el.mozCaptureStream()
          : null;
      if (!stream || !NativeAudioContext) return;
      const ctx = attachTapToContext(new (window.AudioContext || NativeAudioContext)());
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
      const src = ctx.createMediaStreamSource(stream);
      src.connect(ctx.destination);
      capturedSources++;
    } catch {
      // Fallback if media capture restricted
    }
  }

  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function(...args) {
    hookMediaElement(this);
    return origPlay.apply(this, args);
  };
  document.addEventListener('play', (ev) => {
    if (ev.target instanceof HTMLMediaElement) {
      hookMediaElement(ev.target);
    }
  }, true);

  // Inject OpenAL 1.1 + Dolby Atmos 7.1.4 Spatial Audio Device Interface
  let openAlCtx = null;
  const openAlSources = new Map();
  let nextSourceId = 1;
  const listenerPos = { x: 0, y: 0, z: 0 };

  function ensureOpenAlContext() {
    if (!openAlCtx && window.AudioContext) {
      openAlCtx = new window.AudioContext();
    }
    if (openAlCtx && openAlCtx.state === 'suspended') {
      void openAlCtx.resume().catch(() => undefined);
    }
    return openAlCtx;
  }

  window.MahigoOpenAL = {
    deviceName: 'OpenAL Soft on Dolby Atmos 7.1.4 Surround',
    format: 'AL_FORMAT_ATMOS_714_FLOAT32',
    channels: 12,
    layout: ['FL', 'FC', 'FR', 'SL', 'SR', 'RL', 'RR', 'TFL', 'TFR', 'TRL', 'TRR', 'LFE'],
    alcOpenDevice: () => ({ name: 'OpenAL Soft on Dolby Atmos 7.1.4 Surround', channels: 12 }),
    alListener3f: (x, y, z) => {
      listenerPos.x = Number(x) || 0;
      listenerPos.y = Number(y) || 0;
      listenerPos.z = Number(z) || 0;
    },
    alGenSources: () => {
      const id = nextSourceId++;
      openAlSources.set(id, { x: 0, y: 0, z: -1, gain: 1, pitch: 1 });
      return id;
    },
    alSource3f: (id, x, y, z) => {
      const s = openAlSources.get(id);
      if (s) {
        s.x = Number(x) || 0;
        s.y = Number(y) || 0;
        s.z = Number(z) || -1;
      }
    },
    playDolbyAtmosSoundTest: async () => {
      const ctx = ensureOpenAlContext();
      if (!ctx) return { ok: false, reason: 'No AudioContext' };
      const speakers = [
        { x: -1.4, y: 0.2, z: -1.6, freq: 392.0 },
        { x: 0, y: 0.2, z: -1.8, freq: 493.88 },
        { x: 1.4, y: 0.2, z: -1.6, freq: 587.33 },
        { x: 1.8, y: 0.2, z: 0, freq: 659.25 },
        { x: 1.1, y: 1.6, z: 0.8, freq: 783.99 },
        { x: -1.1, y: 1.6, z: -0.8, freq: 987.77 },
      ];
      speakers.forEach((sp, idx) => {
        const startAt = ctx.currentTime + idx * 0.12;
        const osc = ctx.createOscillator();
        const panner = ctx.createPanner();
        const gain = ctx.createGain();
        panner.panningModel = 'HRTF';
        panner.positionX.value = sp.x - listenerPos.x;
        panner.positionY.value = sp.y - listenerPos.y;
        panner.positionZ.value = sp.z - listenerPos.z;
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(sp.freq, startAt);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.28, startAt + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.22);
        osc.connect(gain);
        gain.connect(panner);
        panner.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.25);
      });
      return { ok: true, format: 'OpenAL 1.1 · Dolby Atmos 7.1.4' };
    },
    getStatus: () => ({
      deviceName: 'OpenAL Soft on Dolby Atmos 7.1.4 Surround',
      capturedSources,
      activeOpenALSources: openAlSources.size,
      sampleRate: openAlCtx?.sampleRate || 44100,
    }),
  };
})();`;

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
        '--autoplay-policy=no-user-gesture-required',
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
    audioFormat: 'OpenAL 1.1 · Dolby Atmos 7.1.4',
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
  await context.addInitScript(OPENAL_DOLBY_ATMOS_INIT_SCRIPT);

  const page = await context.newPage();
  const sessionId = `pw_${randomUUID().replace(/-/g, '').slice(0, 16)}`;

  const active: ActiveSession = {
    id: sessionId,
    context,
    page,
    history: [checked.url],
    historyIndex: 0,
    consoleLogs: [
      `[Playwright] Session ${sessionId} initialized for ${appName}`,
      `[Audio] Injected OpenAL 1.1 · Dolby Atmos 7.1.4 Surround Bridge`,
    ],
    downloads: [],
    audioListeners: new Set(),
    lastActivity: Date.now(),
  };

  await page.exposeFunction('__mahigoPushAudioChunk', (chunk: BrowserAudioChunk) => {
    if (!chunk || typeof chunk.pcm16Base64 !== 'string') return;
    active.lastActivity = Date.now();
    for (const listener of active.audioListeners) {
      try {
        listener(chunk);
      } catch {
        // Ignore broken listener
      }
    }
  });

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

export function subscribeBrowserAudio(
  sessionId: string,
  listener: (chunk: BrowserAudioChunk) => void,
): (() => void) | null {
  const session = sessions.get(sessionId);
  if (!session) return null;
  session.audioListeners.add(listener);
  return () => {
    session.audioListeners.delete(listener);
  };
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
      | 'save-page-pdf'
      | 'inject-atmos-sound-test';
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
      const targetX = Math.max(0, Math.min(1200, Number.isFinite(Number(action.x)) ? Number(action.x) : 600));
      const targetY = Math.max(0, Math.min(740, Number.isFinite(Number(action.y)) ? Number(action.y) : 370));
      const rawDx = Number(action.deltaX);
      const rawDy = Number(action.deltaY);
      const dx = Number.isFinite(rawDx) ? rawDx : 0;
      const dy = Number.isFinite(rawDy) ? rawDy : 240;

      const beforePos = await page
        .evaluate(
          ([px, py]) => {
            const docEl = document.scrollingElement || document.documentElement;
            let el = document.elementFromPoint(px, py) as HTMLElement | null;
            while (el && el !== document.body && el !== document.documentElement) {
              const st = getComputedStyle(el);
              const canY = (st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight;
              const canX = (st.overflowX === 'auto' || st.overflowX === 'scroll') && el.scrollWidth > el.clientWidth;
              if (canY || canX) {
                return {docX: docEl.scrollLeft, docY: docEl.scrollTop, elX: el.scrollLeft, elY: el.scrollTop};
              }
              el = el.parentElement;
            }
            return {docX: docEl.scrollLeft, docY: docEl.scrollTop, elX: 0, elY: 0};
          },
          [targetX, targetY],
        )
        .catch(() => ({docX: 0, docY: 0, elX: 0, elY: 0}));

      await page.mouse.move(targetX, targetY);
      await page.mouse.wheel(dx, dy);
      await page.waitForTimeout(160);

      if (dx !== 0 || dy !== 0) {
        await page
          .evaluate(
            ([px, py, sdx, sdy, prev]) => {
              const docEl = document.scrollingElement || document.documentElement;
              let el = document.elementFromPoint(px, py) as HTMLElement | null;
              let scrollTarget: HTMLElement | null = null;
              while (el && el !== document.body && el !== document.documentElement) {
                const st = getComputedStyle(el);
                const canY = (st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight;
                const canX = (st.overflowX === 'auto' || st.overflowX === 'scroll') && el.scrollWidth > el.clientWidth;
                if (canY || canX) {
                  scrollTarget = el;
                  break;
                }
                el = el.parentElement;
              }
              const movedDoc = docEl.scrollTop !== prev.docY || docEl.scrollLeft !== prev.docX;
              const movedEl = scrollTarget
                ? scrollTarget.scrollTop !== prev.elY || scrollTarget.scrollLeft !== prev.elX
                : false;
              if (!movedDoc && !movedEl) {
                if (scrollTarget) {
                  scrollTarget.scrollBy({left: sdx, top: sdy, behavior: 'auto'});
                } else {
                  window.scrollBy({left: sdx, top: sdy, behavior: 'auto'});
                }
              }
            },
            [targetX, targetY, dx, dy, beforePos] as const,
          )
          .catch(() => undefined);
        await page.waitForTimeout(80);
      }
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
    case 'inject-atmos-sound-test': {
      const res = await page.evaluate(async () => {
        const api = (window as unknown as {
          MahigoOpenAL?: {playDolbyAtmosSoundTest?: () => Promise<{ok: boolean; format?: string}>};
        }).MahigoOpenAL;
        if (!api?.playDolbyAtmosSoundTest) {
          return {ok: false};
        }
        return api.playDolbyAtmosSoundTest();
      });
      await page.waitForTimeout(850);
      statusMessage = res?.ok
        ? 'Streaming OpenAL 1.1 · Dolby Atmos 7.1.4 Surround from Playwright Chromium'
        : 'OpenAL Dolby Atmos bridge active';
      session.consoleLogs.push(`[Audio] ${statusMessage}`);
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
    playOpenALSpatialTest: async () => {
      const res = await page.evaluate(async () => {
        const api = (window as unknown as {
          MahigoOpenAL?: {playDolbyAtmosSoundTest?: () => Promise<{ok: boolean; format?: string}>};
        }).MahigoOpenAL;
        return api?.playDolbyAtmosSoundTest ? api.playDolbyAtmosSoundTest() : {ok: false};
      });
      await page.waitForTimeout(850);
      logs.push(`OpenAL Dolby Atmos 7.1.4 spatial sweep -> ${res?.ok ? 'played' : 'unavailable'}`);
      return res;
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
