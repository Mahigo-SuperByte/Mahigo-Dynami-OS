import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {MatIconModule} from '@angular/material/icon';
import {OsState} from '../../core/services/os-state';
import {AtmosAudio} from '../../core/services/atmos-audio';
import {getAppDefinition} from '../../core/data/apps-catalog';
import {OsFolder, SurroundFormatId} from '../../core/models/os-types';

interface ContextMenuState {
  open: boolean;
  screenX: number;
  screenY: number;
  pageX: number;
  pageY: number;
  tagName: string;
  selectorHint: string;
  href: string | null;
  src: string | null;
  isFileInput: boolean;
}

@Component({
  selector: 'app-playwright-browser',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="h-full flex flex-col overflow-hidden" style="background: var(--os-bg); color: var(--os-text);">
      <!-- Browser Navigation & Toolbar -->
      <div
        class="p-2 border-b flex flex-wrap items-center gap-1.5 shrink-0"
        style="background: var(--os-surface); border-color: var(--os-border);"
      >
        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            (click)="sendAction({type: 'back'})"
            [disabled]="!canGoBack() || loading()"
            class="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35"
            aria-label="Back"
            title="Back"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">arrow_back</mat-icon>
          </button>
          <button
            type="button"
            (click)="sendAction({type: 'forward'})"
            [disabled]="!canGoForward() || loading()"
            class="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35"
            aria-label="Forward"
            title="Forward"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">arrow_forward</mat-icon>
          </button>
          <button
            type="button"
            (click)="sendAction({type: 'reload'})"
            [disabled]="loading()"
            class="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35"
            aria-label="Reload page"
            title="Reload"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">refresh</mat-icon>
          </button>
          <button
            type="button"
            (click)="scrollByStep(0, -420)"
            [disabled]="!sessionId()"
            class="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35"
            aria-label="Scroll page up"
            title="Scroll Up"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">keyboard_arrow_up</mat-icon>
          </button>
          <button
            type="button"
            (click)="scrollByStep(0, 420)"
            [disabled]="!sessionId()"
            class="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-35"
            aria-label="Scroll page down"
            title="Scroll Down"
          >
            <mat-icon class="!text-[17px] !w-[17px] !h-[17px]">keyboard_arrow_down</mat-icon>
          </button>
        </div>

        <!-- URL Address Form -->
        <form (submit)="navigateToInput($event)" class="flex-1 min-w-[200px] flex items-center gap-1.5">
          <div class="relative flex-1">
            <mat-icon
              class="!text-[15px] !w-4 !h-4 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style="color: var(--os-accent);"
            >
              lock
            </mat-icon>
            <input
              type="text"
              [value]="urlInput()"
              (input)="urlInput.set($any($event.target).value)"
              aria-label="Playwright browser URL"
              placeholder="https://..."
              class="w-full pl-8 pr-3 py-1.5 rounded-lg border text-xs font-mono outline-none"
              style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
            />
          </div>
          <button
            type="submit"
            [disabled]="loading()"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0"
            style="background: var(--os-accent); color: var(--os-accent-contrast);"
          >
            Go
          </button>
        </form>

        <!-- Playwright Download / Upload / Automation Controls -->
        <div class="flex items-center gap-1 shrink-0">
          <button
            type="button"
            (click)="sendAction({type: 'save-page-screenshot', appName: appTitle()})"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap"
            style="border-color: var(--os-border); background: var(--os-surface-2);"
            title="Capture screenshot directly into File Manager"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4" style="color: var(--os-accent);">photo_camera</mat-icon>
            <span class="hidden md:inline">Save PNG</span>
          </button>

          <button
            type="button"
            (click)="sendAction({type: 'save-page-pdf', appName: appTitle()})"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap"
            style="border-color: var(--os-border); background: var(--os-surface-2);"
            title="Download PDF into File Manager"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4" style="color: var(--os-accent);">picture_as_pdf</mat-icon>
            <span class="hidden md:inline">Save PDF</span>
          </button>

          <button
            type="button"
            (click)="toggleUploadDrawer()"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap"
            [style.border-color]="uploadDrawerOpen() ? 'var(--os-accent)' : 'var(--os-border)'"
            style="background: var(--os-surface-2);"
            title="Upload file into page from File Manager or System"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4">upload</mat-icon>
            <span class="hidden lg:inline">Upload</span>
          </button>

          <button
            type="button"
            (click)="toggleAutoDrawer()"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium whitespace-nowrap"
            [style.border-color]="autoDrawerOpen() ? 'var(--os-accent)' : 'var(--os-border)'"
            [style.background]="autoDrawerOpen() ? 'var(--os-accent-soft)' : 'var(--os-surface-2)'"
            title="Playwright Automation Script Runner"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4" style="color: var(--os-accent);">smart_toy</mat-icon>
            <span>Automate</span>
          </button>
        </div>
      </div>

      <!-- Keyboard Input Injector Bar -->
      <div
        class="px-2.5 py-1.5 border-b flex flex-wrap items-center gap-2 text-xs shrink-0"
        style="background: var(--os-surface-2); border-color: var(--os-border);"
      >
        <form (submit)="sendTypedText($event)" class="flex-1 min-w-[200px] flex items-center gap-1.5">
          <input
            type="text"
            [value]="typeInput()"
            (input)="typeInput.set($any($event.target).value)"
            placeholder="Type into focused page input (e.g. search query)..."
            aria-label="Send keyboard input to Playwright page"
            class="flex-1 px-2.5 py-1 rounded-md border text-[11px] outline-none"
            style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
          />
          <button
            type="submit"
            class="px-2.5 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap"
            style="border-color: var(--os-border); background: var(--os-surface);"
          >
            Type &amp; Enter
          </button>
        </form>

        <div class="flex flex-wrap items-center gap-1.5 text-[11px]" style="color: var(--os-muted);">
          <button
            type="button"
            (click)="toggleBrowserAudioMute()"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium"
            [style.border-color]="!atmos.browserAudioMuted() ? 'var(--os-accent)' : 'var(--os-border)'"
            [style.background]="atmos.browserStreamActive() ? 'var(--os-accent-soft)' : 'var(--os-surface)'"
            [style.color]="'var(--os-text)'"
            [attr.aria-label]="atmos.browserAudioMuted() ? 'Unmute Browser Sound' : 'Mute Browser Sound'"
            title="Toggle Playwright Chromium OpenAL Dolby Atmos Audio"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5" style="color: var(--os-accent);">
              {{ atmos.browserAudioMuted() ? 'volume_off' : 'surround_sound' }}
            </mat-icon>
            <span class="whitespace-nowrap">
              {{ atmos.browserAudioMuted() ? 'Muted' : 'OpenAL' }}
            </span>
            @if (atmos.browserStreamActive()) {
              <span
                class="inline-block h-1.5 w-6 rounded-full overflow-hidden ml-0.5"
                style="background: var(--os-bg);"
              >
                <span
                  class="block h-full transition-all duration-75"
                  [style.width.%]="atmos.browserAudioPeak() * 100"
                  style="background: var(--os-accent);"
                ></span>
              </span>
            }
          </button>

          <select
            [value]="atmos.surroundFormat()"
            (change)="onSurroundFormatChange($any($event.target).value)"
            aria-label="Playwright Surround Format"
            class="px-1.5 py-0.5 rounded-md border text-[11px] outline-none"
            style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
          >
            <option value="dolby-atmos-7.1.4">Dolby Atmos 7.1.4</option>
            <option value="openal-hrtf-3d">OpenAL HRTF 3D</option>
            <option value="cinema-5.1">Cinema 5.1</option>
            <option value="binaural-stereo">Binaural Stereo</option>
          </select>

          <button
            type="button"
            (click)="runBrowserAtmosSoundTest()"
            [disabled]="loading() || !sessionId()"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap disabled:opacity-40"
            style="border-color: var(--os-border); background: var(--os-surface); color: var(--os-text);"
            title="Inject and stream a live OpenAL + Dolby Atmos 7.1.4 test from Chromium"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5" style="color: var(--os-accent);">graphic_eq</mat-icon>
            <span>Atmos Test</span>
          </button>

          <span aria-hidden="true">·</span>
          <span class="truncate max-w-[180px]">{{ statusText() }}</span>
        </div>
      </div>

      <!-- Optional File Upload Bridge Drawer -->
      @if (uploadDrawerOpen()) {
        <div
          class="p-2.5 border-b flex flex-wrap items-center gap-2 text-xs shrink-0"
          style="background: var(--os-surface); border-color: var(--os-border);"
        >
          <span class="font-medium">Send file to Playwright page input:</span>
          <label
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer text-[11px]"
            style="border-color: var(--os-border); background: var(--os-bg);"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">computer</mat-icon>
            <span>From System File Manager</span>
            <input type="file" class="hidden" (change)="importAndUploadToPage($event)" />
          </label>
          @for (f of os.files().slice(0, 5); track f.id) {
            @if (f.serverFileId) {
              <button
                type="button"
                (click)="sendAction({type: 'upload', serverFileId: f.serverFileId})"
                class="px-2 py-1 rounded-md border text-[11px] truncate max-w-[140px]"
                style="border-color: var(--os-border);"
              >
                {{ f.name }}
              </button>
            }
          }
        </div>
      }

      <!-- Main Viewport + Optional Automation Drawer -->
      <div class="flex-1 min-h-0 flex overflow-hidden relative">
        <!-- Playwright Chromium Viewport -->
        <div
          #viewportContainer
          class="flex-1 min-w-0 relative overflow-hidden flex items-center justify-center bg-black/40 outline-none touch-none"
          tabindex="0"
          (keydown)="onViewportKeyDown($event)"
          (wheel)="onViewportWheel($event)"
          (touchstart)="onViewportTouchStart($event)"
          (touchmove)="onViewportTouchMove($event)"
          (touchend)="onViewportTouchEnd()"
        >
          @if (loading() && !screenshotSrc()) {
            <div class="p-8 text-center">
              <mat-icon class="!text-[36px] !w-9 !h-9 animate-spin mb-2" style="color: var(--os-accent);">sync</mat-icon>
              <p class="text-sm font-medium">Launching Microsoft Playwright Chromium...</p>
              <p class="text-xs mt-1" style="color: var(--os-muted);">{{ urlInput() }}</p>
            </div>
          } @else if (errorMsg() && !screenshotSrc()) {
            <div class="max-w-md p-6 rounded-xl border text-center" style="background: var(--os-surface); border-color: var(--os-border);">
              <mat-icon class="!text-[32px] !w-8 !h-8 mb-2 text-amber-400">warning</mat-icon>
              <p class="text-sm font-semibold mb-1">{{ appTitle() }} Notice</p>
              <p class="text-xs mb-4" style="color: var(--os-muted);">{{ errorMsg() }}</p>
              <button
                type="button"
                (click)="initSession(urlInput())"
                class="px-4 py-2 rounded-lg text-xs font-semibold"
                style="background: var(--os-accent); color: var(--os-accent-contrast);"
              >
                Retry in Playwright
              </button>
            </div>
          } @else if (screenshotSrc()) {
            <div class="relative w-full h-full flex items-center justify-center p-2">
              <img
                #frameImg
                tabindex="0"
                [src]="screenshotSrc()"
                [alt]="pageTitle() + ' Playwright Chromium viewport'"
                referrerpolicy="no-referrer"
                (click)="onViewportClick($event)"
                (keydown.enter)="sendAction({type: 'key', key: 'Enter'})"
                (contextmenu)="onViewportContextMenu($event)"
                class="max-w-full max-h-full object-contain rounded-lg border shadow-md select-none outline-none"
                style="border-color: var(--os-border);"
              />
              @if (loading()) {
                <div
                  class="absolute top-4 right-4 px-2.5 py-1 rounded-md text-[11px] font-medium border"
                  style="background: var(--os-surface); border-color: var(--os-border);"
                >
                  Syncing...
                </div>
              }
            </div>
          }

          <!-- Right-Click Custom Playwright Context Menu -->
          @if (contextMenu().open) {
            <div
              role="menu"
              tabindex="-1"
              class="fixed z-[9999] w-60 rounded-xl border p-1.5 shadow-xl text-xs outline-none"
              [style.left.px]="contextMenu().screenX"
              [style.top.px]="contextMenu().screenY"
              style="background: var(--os-surface); border-color: var(--os-border); color: var(--os-text);"
              (click)="$event.stopPropagation()"
              (keydown.escape)="closeContextMenu()"
            >
              <div class="px-2.5 py-1.5 border-b text-[11px] truncate" style="border-color: var(--os-border); color: var(--os-muted);">
                &lt;{{ contextMenu().tagName.toLowerCase() }}&gt; {{ contextMenu().selectorHint }}
              </div>
              <button
                type="button"
                (click)="triggerContextAction('click')"
                class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center gap-2"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">ads_click</mat-icon>
                <span>Click Element</span>
              </button>
              @if (contextMenu().href) {
                <button
                  type="button"
                  (click)="openContextLink()"
                  class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center gap-2"
                >
                  <mat-icon class="!text-[15px] !w-4 !h-4">open_in_new</mat-icon>
                  <span>Open Link in New Window</span>
                </button>
              }
              <button
                type="button"
                (click)="triggerContextAction('save-html')"
                class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center gap-2"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">code</mat-icon>
                <span>Save Page HTML to File Manager</span>
              </button>
              <button
                type="button"
                (click)="triggerContextAction('save-pdf')"
                class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center gap-2"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">picture_as_pdf</mat-icon>
                <span>Download PDF to File Manager</span>
              </button>
              <button
                type="button"
                (click)="triggerContextAction('save-png')"
                class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center gap-2"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">screenshot</mat-icon>
                <span>Capture PNG to File Manager</span>
              </button>
              <button
                type="button"
                (click)="triggerContextAction('reload')"
                class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 flex items-center gap-2"
              >
                <mat-icon class="!text-[15px] !w-4 !h-4">refresh</mat-icon>
                <span>Reload Page</span>
              </button>
            </div>
          }
        </div>

        <!-- Playwright Automation Script Drawer -->
        @if (autoDrawerOpen()) {
          <aside
            class="w-80 shrink-0 border-l flex flex-col overflow-hidden"
            style="background: var(--os-surface); border-color: var(--os-border);"
          >
            <div class="p-3 border-b flex items-center justify-between" style="border-color: var(--os-border);">
              <span class="text-xs font-semibold">Playwright Automation</span>
              <button
                type="button"
                (click)="runAutomation()"
                [disabled]="automating()"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold"
                style="background: var(--os-accent); color: var(--os-accent-contrast);"
              >
                <mat-icon class="!text-[14px] !w-3.5 !h-3.5">play_arrow</mat-icon>
                <span>{{ automating() ? 'Running...' : 'Run Script' }}</span>
              </button>
            </div>
            <textarea
              [value]="automationCode()"
              (input)="automationCode.set($any($event.target).value)"
              aria-label="Playwright automation script"
              spellcheck="false"
              class="h-48 p-3 font-mono text-[11px] leading-relaxed resize-none outline-none border-b"
              style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
            ></textarea>
            <div class="flex-1 p-3 overflow-y-auto font-mono text-[11px] space-y-1">
              <div class="font-semibold mb-1" style="color: var(--os-muted);">Console &amp; Automation Output</div>
              @for (log of consoleLogs(); track $index) {
                <div class="break-words opacity-90">{{ log }}</div>
              }
            </div>
          </aside>
        }
      </div>
    </div>
  `,
})
export class PlaywrightBrowser {
  readonly appId = input<string>('browser');
  readonly initialUrl = input<string>('https://www.wolframalpha.com');

  readonly os = inject(OsState);
  readonly atmos = inject(AtmosAudio);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);
  private readonly frameImg = viewChild<ElementRef<HTMLImageElement>>('frameImg');

  readonly sessionId = signal<string | null>(null);
  readonly urlInput = signal('https://www.wolframalpha.com');
  readonly typeInput = signal('');
  readonly pageTitle = signal('Playwright Chromium');
  readonly screenshotSrc = signal('');
  readonly canGoBack = signal(false);
  readonly canGoForward = signal(false);
  readonly loading = signal(true);
  readonly automating = signal(false);
  readonly errorMsg = signal<string | null>(null);
  readonly statusText = signal('Connecting...');
  readonly consoleLogs = signal<string[]>([]);
  readonly autoDrawerOpen = signal(false);
  readonly uploadDrawerOpen = signal(false);
  readonly automationCode = signal(
    `const title = await pw.title();\nconst links = await pw.extractLinks();\nawait pw.saveToFileManager('page_links.json', JSON.stringify({ title, links }, null, 2), 'application/json');\npw.log('Extracted', links.length, 'links from', title);\nreturn links.length;`,
  );
  readonly contextMenu = signal<ContextMenuState>({
    open: false,
    screenX: 0,
    screenY: 0,
    pageX: 0,
    pageY: 0,
    tagName: 'DIV',
    selectorHint: 'body',
    href: null,
    src: null,
    isFileInput: false,
  });

  private audioSource: EventSource | null = null;
  private wheelTimer: ReturnType<typeof setTimeout> | null = null;
  private wheelInFlight = false;
  private pendingWheelDx = 0;
  private pendingWheelDy = 0;
  private lastWheelX = 600;
  private lastWheelY = 370;
  private lastTouchY: number | null = null;
  private lastTouchX: number | null = null;

  appTitle(): string {
    return getAppDefinition(this.appId())?.name ?? 'Playwright Browser';
  }

  constructor() {
    if (!this.isBrowser) return;

    const closeMenu = () => {
      if (this.contextMenu().open) {
        this.contextMenu.update((m) => ({...m, open: false}));
      }
    };
    window.addEventListener('click', closeMenu);

    setTimeout(() => {
      const def = getAppDefinition(this.appId());
      const startUrl = this.initialUrl() || def?.url || 'https://www.wolframalpha.com';
      this.urlInput.set(startUrl);
      if (def?.sampleAutomation) {
        this.automationCode.set(def.sampleAutomation);
      }
      void this.initSession(startUrl);
    }, 50);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('click', closeMenu);
      if (this.wheelTimer) {
        clearTimeout(this.wheelTimer);
        this.wheelTimer = null;
      }
      this.disconnectAudioStream();
      const id = this.sessionId();
      if (id) {
        void fetch(`/api/browser/session/${encodeURIComponent(id)}`, {method: 'DELETE'}).catch(() => undefined);
      }
    });
  }

  async initSession(url: string): Promise<void> {
    this.loading.set(true);
    this.errorMsg.set(null);
    this.statusText.set('Starting Chromium...');
    this.disconnectAudioStream();
    try {
      const res = await fetch('/api/browser/session', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({url, appName: this.appTitle()}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to open Playwright session');
      this.sessionId.set(data.sessionId);
      this.os.activeBrowserSessionId.set(data.sessionId);
      this.connectAudioStream(data.sessionId);
      await this.applyView(data);
    } catch (err) {
      this.errorMsg.set(err instanceof Error ? err.message : 'Browser session error');
      this.statusText.set('Connection error');
    } finally {
      this.loading.set(false);
    }
  }

  private connectAudioStream(sessionId: string): void {
    if (!this.isBrowser || typeof EventSource === 'undefined') return;
    this.disconnectAudioStream();
    const es = new EventSource(`/api/browser/session/${encodeURIComponent(sessionId)}/audio-stream`);
    es.addEventListener('ready', () => {
      this.atmos.browserAudioConnected.set(true);
    });
    es.addEventListener('pcm', (ev: Event) => {
      const msg = ev as MessageEvent<string>;
      try {
        const chunk = JSON.parse(msg.data) as {
          pcm16Base64: string;
          sampleRate: number;
          channels: number;
          rms?: number;
        };
        if (chunk?.pcm16Base64) {
          this.atmos.ingestBrowserPcmChunk(chunk.pcm16Base64, chunk.sampleRate, chunk.channels, chunk.rms);
        }
      } catch {
        // Ignore invalid chunk JSON
      }
    });
    es.addEventListener('ended', () => {
      this.disconnectAudioStream();
    });
    this.audioSource = es;
  }

  private disconnectAudioStream(): void {
    if (this.audioSource) {
      this.audioSource.close();
      this.audioSource = null;
    }
    this.atmos.browserAudioConnected.set(false);
    this.atmos.browserStreamActive.set(false);
  }

  toggleBrowserAudioMute(): void {
    this.atmos.unlockAudio();
    this.atmos.setBrowserMuted(!this.atmos.browserAudioMuted());
  }

  onSurroundFormatChange(value: string): void {
    this.atmos.unlockAudio();
    const valid: SurroundFormatId[] = [
      'dolby-atmos-7.1.4',
      'openal-hrtf-3d',
      'cinema-5.1',
      'binaural-stereo',
    ];
    if (valid.includes(value as SurroundFormatId)) {
      this.atmos.setSurroundFormat(value as SurroundFormatId);
    }
  }

  runBrowserAtmosSoundTest(): void {
    this.atmos.unlockAudio();
    if (this.atmos.browserAudioMuted()) {
      this.atmos.setBrowserMuted(false);
    }
    void this.sendAction({type: 'inject-atmos-sound-test'});
  }

  toggleUploadDrawer(): void {
    this.uploadDrawerOpen.update((v) => !v);
  }

  toggleAutoDrawer(): void {
    this.autoDrawerOpen.update((v) => !v);
  }

  closeContextMenu(): void {
    this.contextMenu.update((m) => ({...m, open: false}));
  }

  private async applyView(view: {
    url?: string;
    title?: string;
    screenshotBase64?: string;
    canGoBack?: boolean;
    canGoForward?: boolean;
    consoleLogs?: string[];
    downloads?: {
      name: string;
      folder: OsFolder;
      mimeType: string;
      size: number;
      sourceApp: string;
      contentText: string;
      serverFileId: string;
      isExecutable: boolean;
    }[];
    statusMessage?: string;
  }): Promise<void> {
    if (view.url) this.urlInput.set(view.url);
    if (view.title) this.pageTitle.set(view.title);
    if (view.screenshotBase64) {
      this.screenshotSrc.set(`data:image/jpeg;base64,${view.screenshotBase64}`);
    }
    this.canGoBack.set(Boolean(view.canGoBack));
    this.canGoForward.set(Boolean(view.canGoForward));
    if (view.consoleLogs) this.consoleLogs.set(view.consoleLogs);
    this.statusText.set(view.statusMessage || view.title || 'Ready');

    if (view.downloads?.length) {
      for (const dl of view.downloads) {
        await this.os.addFile({
          name: dl.name,
          folder: dl.folder || 'Downloads',
          mimeType: dl.mimeType,
          size: dl.size,
          sourceApp: dl.sourceApp || this.appTitle(),
          contentText: dl.contentText,
          serverFileId: dl.serverFileId,
          isExecutable: dl.isExecutable,
        });
      }
    }
  }

  async sendAction(action: Record<string, unknown>, quiet = false): Promise<void> {
    const id = this.sessionId();
    if (!id) return;
    if (!quiet) this.loading.set(true);
    try {
      const res = await fetch(`/api/browser/session/${encodeURIComponent(id)}/action`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(action),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Action failed');
      if (data.view) await this.applyView(data.view);
      if (data.savedFile) {
        const sf = data.savedFile;
        await this.os.addFile({
          name: sf.name,
          folder: sf.folder || 'Downloads',
          mimeType: sf.mimeType,
          size: sf.size,
          sourceApp: sf.sourceApp || this.appTitle(),
          contentText: sf.contentText,
          serverFileId: sf.serverFileId,
          isExecutable: sf.isExecutable,
        });
      }
    } catch (err) {
      this.statusText.set(err instanceof Error ? err.message : 'Action error');
      this.atmos.playSpatialTone('error');
    } finally {
      if (!quiet) this.loading.set(false);
    }
  }

  navigateToInput(ev: Event): void {
    ev.preventDefault();
    this.atmos.unlockAudio();
    const url = this.urlInput().trim();
    if (!url) return;
    if (!this.sessionId()) {
      void this.initSession(url);
    } else {
      void this.sendAction({type: 'navigate', url});
    }
  }

  sendTypedText(ev: Event): void {
    ev.preventDefault();
    this.atmos.unlockAudio();
    const text = this.typeInput();
    if (!text) return;
    this.typeInput.set('');
    void this.sendAction({type: 'type', text, submit: true});
  }

  private mapCoords(ev: MouseEvent): {x: number; y: number} {
    const img = this.frameImg()?.nativeElement;
    if (!img) return {x: 0, y: 0};
    const rect = img.getBoundingClientRect();
    const x = Math.round(((ev.clientX - rect.left) / Math.max(1, rect.width)) * 1200);
    const y = Math.round(((ev.clientY - rect.top) / Math.max(1, rect.height)) * 740);
    return {x, y};
  }

  onViewportClick(ev: MouseEvent): void {
    this.atmos.unlockAudio();
    const {x, y} = this.mapCoords(ev);
    this.atmos.playSpatialTone('click', ev.clientX / Math.max(1, window.innerWidth), ev.clientY / Math.max(1, window.innerHeight));
    void this.sendAction({type: 'click', x, y, button: 'left'});
  }

  async onViewportContextMenu(ev: MouseEvent): Promise<void> {
    ev.preventDefault();
    ev.stopPropagation();
    const {x, y} = this.mapCoords(ev);
    const id = this.sessionId();
    let inspected = {
      tagName: 'PAGE',
      selectorHint: 'body',
      href: null as string | null,
      src: null as string | null,
      isFileInput: false,
    };
    if (id) {
      try {
        const res = await fetch(`/api/browser/session/${encodeURIComponent(id)}/inspect`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({x, y}),
        });
        if (res.ok) inspected = await res.json();
      } catch {
        // ignore inspect error
      }
    }
    this.contextMenu.set({
      open: true,
      screenX: Math.min(window.innerWidth - 250, ev.clientX),
      screenY: Math.min(window.innerHeight - 240, ev.clientY),
      pageX: x,
      pageY: y,
      tagName: inspected.tagName,
      selectorHint: inspected.selectorHint,
      href: inspected.href,
      src: inspected.src,
      isFileInput: inspected.isFileInput,
    });
  }

  triggerContextAction(kind: 'click' | 'save-html' | 'save-pdf' | 'save-png' | 'reload'): void {
    const cm = this.contextMenu();
    this.contextMenu.update((m) => ({...m, open: false}));
    switch (kind) {
      case 'click':
        void this.sendAction({type: 'click', x: cm.pageX, y: cm.pageY, button: 'left'});
        break;
      case 'save-html':
        void this.sendAction({type: 'save-page-html', appName: this.appTitle()});
        break;
      case 'save-pdf':
        void this.sendAction({type: 'save-page-pdf', appName: this.appTitle()});
        break;
      case 'save-png':
        void this.sendAction({type: 'save-page-screenshot', appName: this.appTitle()});
        break;
      case 'reload':
        void this.sendAction({type: 'reload'});
        break;
    }
  }

  openContextLink(): void {
    const href = this.contextMenu().href;
    this.contextMenu.update((m) => ({...m, open: false}));
    if (href) {
      this.os.openApp('browser', {initialUrl: href});
    }
  }

  scrollByStep(deltaX: number, deltaY: number): void {
    this.atmos.unlockAudio();
    this.queueWheelDelta(deltaX, deltaY, 600, 370);
  }

  private queueWheelDelta(deltaX: number, deltaY: number, x: number, y: number): void {
    this.pendingWheelDx += deltaX;
    this.pendingWheelDy += deltaY;
    this.lastWheelX = x;
    this.lastWheelY = y;

    if (this.wheelInFlight || this.wheelTimer) return;
    this.wheelTimer = setTimeout(() => {
      this.wheelTimer = null;
      void this.flushWheelQueue();
    }, 65);
  }

  private async flushWheelQueue(): Promise<void> {
    if (this.wheelInFlight) return;
    const dx = Math.round(this.pendingWheelDx);
    const dy = Math.round(this.pendingWheelDy);
    this.pendingWheelDx = 0;
    this.pendingWheelDy = 0;
    if (dx === 0 && dy === 0) return;

    this.wheelInFlight = true;
    try {
      await this.sendAction(
        {
          type: 'wheel',
          deltaX: dx,
          deltaY: dy,
          x: this.lastWheelX,
          y: this.lastWheelY,
        },
        true,
      );
    } finally {
      this.wheelInFlight = false;
      if (Math.abs(this.pendingWheelDx) >= 1 || Math.abs(this.pendingWheelDy) >= 1) {
        void this.flushWheelQueue();
      }
    }
  }

  onViewportWheel(ev: WheelEvent): void {
    if (!this.sessionId()) return;
    ev.preventDefault();
    ev.stopPropagation();

    const multiplier = ev.deltaMode === 1 ? 36 : ev.deltaMode === 2 ? 600 : 1;
    const dx = ev.deltaX * multiplier;
    const dy = ev.deltaY * multiplier;
    const {x, y} = this.mapCoords(ev);
    this.queueWheelDelta(dx, dy, x || 600, y || 370);
  }

  onViewportTouchStart(ev: TouchEvent): void {
    const t = ev.touches[0];
    if (!t) return;
    this.lastTouchX = t.clientX;
    this.lastTouchY = t.clientY;
  }

  onViewportTouchMove(ev: TouchEvent): void {
    if (!this.sessionId()) return;
    const t = ev.touches[0];
    if (!t || this.lastTouchY === null || this.lastTouchX === null) return;
    ev.preventDefault();
    const dx = (this.lastTouchX - t.clientX) * 1.4;
    const dy = (this.lastTouchY - t.clientY) * 1.4;
    this.lastTouchX = t.clientX;
    this.lastTouchY = t.clientY;
    this.queueWheelDelta(dx, dy, 600, 370);
  }

  onViewportTouchEnd(): void {
    this.lastTouchX = null;
    this.lastTouchY = null;
  }

  onViewportKeyDown(ev: KeyboardEvent): void {
    if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'PageDown', 'PageUp', 'Home', 'End', 'Enter', 'Backspace', 'Tab', 'Escape'].includes(ev.key)) {
      ev.preventDefault();
      void this.sendAction({type: 'key', key: ev.key});
    } else if (ev.key === ' ') {
      ev.preventDefault();
      this.scrollByStep(0, ev.shiftKey ? -500 : 500);
    } else if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey) {
      void this.sendAction({type: 'type', text: ev.key});
    }
  }

  async importAndUploadToPage(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]);
    const res = await fetch('/api/files/import', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        folder: 'Imported',
        base64Content: btoa(bin),
        sourceApp: 'Browser Upload',
      }),
    });
    const meta = await res.json();
    await this.os.addFile({
      name: meta.name || file.name,
      folder: 'Imported',
      mimeType: meta.mimeType,
      size: meta.size,
      sourceApp: 'Browser Upload',
      contentText: meta.contentText || '',
      serverFileId: meta.serverFileId,
      isExecutable: meta.isExecutable,
    });
    if (meta.serverFileId) {
      await this.sendAction({type: 'upload', serverFileId: meta.serverFileId});
    }
    input.value = '';
  }

  async runAutomation(): Promise<void> {
    const id = this.sessionId();
    if (!id) return;
    this.automating.set(true);
    try {
      const res = await fetch(`/api/browser/session/${encodeURIComponent(id)}/automate`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({code: this.automationCode(), appName: this.appTitle()}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Automation failed');
      if (data.view) await this.applyView(data.view);
      this.consoleLogs.update((prev) => [...prev, ...(data.logs || [])]);
      for (const sf of data.savedFiles || []) {
        await this.os.addFile({
          name: sf.name,
          folder: sf.folder || 'Downloads',
          mimeType: sf.mimeType,
          size: sf.size,
          sourceApp: sf.sourceApp || this.appTitle(),
          contentText: sf.contentText,
          serverFileId: sf.serverFileId,
          isExecutable: sf.isExecutable,
        });
      }
      this.atmos.playSpatialTone('notify');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Automation failed';
      this.consoleLogs.update((prev) => [...prev, `[Error] ${msg}`]);
      this.atmos.playSpatialTone('error');
    } finally {
      this.automating.set(false);
    }
  }
}
