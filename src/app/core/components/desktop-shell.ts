import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {MatIconModule} from '@angular/material/icon';
import {OsState} from '../services/os-state';
import {AtmosAudio} from '../services/atmos-audio';
import {OS_APPS_CATALOG, getAppDefinition} from '../data/apps-catalog';
import {AppCategory} from '../models/os-types';
import {OsWindow} from './os-window';
import {FileManager} from '../../apps/file-manager/file-manager';
import {ZshTerminal} from '../../apps/terminal/zsh-terminal';
import {JsForge} from '../../apps/js-forge/js-forge';
import {PlaywrightBrowser} from '../../apps/playwright-browser/playwright-browser';
import {AtmosStudio} from '../../apps/atmos-studio/atmos-studio';
import {ThemeStudio} from '../../apps/theme-studio/theme-studio';
import {SystemMonitor} from '../../apps/system-monitor/system-monitor';

const CATEGORIES: ('All' | AppCategory)[] = [
  'All',
  'System',
  'AI & Research',
  'Design & Media',
  'Utilities & PDF',
  'Security & Web',
  'Learning & Career',
  'Gaming & Creative',
];

const DESKTOP_SHORTCUT_IDS = [
  'browser',
  'file-manager',
  'terminal',
  'js-forge',
  'atmos-studio',
  'theme-studio',
  'perplexity',
  'photopea',
  'canva',
  'wolfram-alpha',
  'ilovepdf',
  'frvr',
];

const DOCK_PINNED_IDS = [
  'browser',
  'file-manager',
  'terminal',
  'js-forge',
  'atmos-studio',
  'theme-studio',
];

@Component({
  selector: 'app-desktop-shell',
  imports: [
    MatIconModule,
    OsWindow,
    FileManager,
    ZshTerminal,
    JsForge,
    PlaywrightBrowser,
    AtmosStudio,
    ThemeStudio,
    SystemMonitor,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="relative h-screen w-screen overflow-hidden select-none os-surface-transition"
      style="background-color: var(--os-bg); color: var(--os-text);"
    >
      <!-- Wallpaper + Scrim -->
      <div
        class="pointer-events-none fixed inset-0 bg-cover bg-center transition-all duration-700"
        style="background-image: var(--os-wallpaper);"
        aria-hidden="true"
      ></div>
      <div
        class="pointer-events-none fixed inset-0 transition-colors duration-500"
        [style.background]="
          os.colorMode() === 'dark'
            ? 'linear-gradient(180deg, rgba(6,11,24,0.45) 0%, rgba(6,11,24,0.68) 100%)'
            : 'linear-gradient(180deg, rgba(255,255,255,0.42) 0%, rgba(240,245,255,0.68) 100%)'
        "
        aria-hidden="true"
      ></div>

      <!-- Top OS Menu Bar -->
      <header
        class="fixed top-0 left-0 right-0 h-11 z-[5000] px-4 border-b backdrop-blur-md flex items-center justify-between gap-4 os-surface-transition"
        style="background: color-mix(in srgb, var(--os-surface) 84%, transparent); border-color: var(--os-border);"
      >
        <!-- Left Brand & Apps Button -->
        <div class="flex items-center gap-3 shrink-0">
          <button
            type="button"
            (click)="toggleLauncher()"
            class="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors"
            [style.background]="os.launcherOpen() ? 'var(--os-accent)' : 'var(--os-surface-2)'"
            [style.color]="os.launcherOpen() ? 'var(--os-accent-contrast)' : 'var(--os-text)'"
            [style.border-color]="'var(--os-border)'"
            aria-label="Open Applications Launcher"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">apps</mat-icon>
            <span>Apps</span>
          </button>

          <span class="font-display font-bold text-sm tracking-tight whitespace-nowrap">
            Mahigo Dynami OS
          </span>
        </div>

        <!-- Center Search Trigger -->
        <button
          type="button"
          (click)="os.launcherOpen.set(true)"
          class="hidden md:inline-flex items-center gap-2 px-3.5 py-1 rounded-lg border text-xs whitespace-nowrap"
          style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-muted);"
          aria-label="Search 36 apps and scripts"
        >
          <mat-icon class="!text-[15px] !w-4 !h-4">search</mat-icon>
          <span>Search 36 Playwright &amp; System Apps (Ctrl+K)</span>
        </button>

        <!-- Right Quick Controls -->
        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            (click)="os.openApp('atmos-studio')"
            class="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs whitespace-nowrap"
            style="background: var(--os-surface-2); border-color: var(--os-border);"
            aria-label="Open Dolby Atmos Audio Studio"
            title="Dolby Atmos 7.1.4"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4" style="color: var(--os-accent);">surround_sound</mat-icon>
            <span class="capitalize">{{ atmos.preset() }}</span>
          </button>

          <button
            type="button"
            (click)="os.toggleColorMode()"
            class="p-1.5 rounded-lg border transition-colors"
            style="background: var(--os-surface-2); border-color: var(--os-border);"
            [attr.aria-label]="os.colorMode() === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'"
            title="Toggle Dark / Light Mode"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">
              {{ os.colorMode() === 'dark' ? 'light_mode' : 'dark_mode' }}
            </mat-icon>
          </button>

          <button
            type="button"
            (click)="os.openApp('theme-studio')"
            class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium whitespace-nowrap"
            style="background: var(--os-surface-2); border-color: var(--os-border);"
            aria-label="Open Gemstone Theme Studio"
          >
            <span class="h-2.5 w-2.5 rounded-full shrink-0" [style.background]="os.activeTheme().swatch"></span>
            <span class="hidden sm:inline">{{ os.activeTheme().name }}</span>
          </button>

          <span class="text-xs font-mono tabular-nums px-1.5 whitespace-nowrap" style="color: var(--os-muted);">
            {{ clockText() }}
          </span>

          <button
            type="button"
            (click)="os.signOutUser()"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs whitespace-nowrap"
            style="background: var(--os-surface-2); border-color: var(--os-border);"
            aria-label="Sign out of Mahigo Dynami OS"
            title="Sign Out"
          >
            <mat-icon class="!text-[15px] !w-4 !h-4">logout</mat-icon>
            <span class="hidden lg:inline">{{ os.userProfile()?.handle }}</span>
          </button>
        </div>
      </header>

      <!-- Desktop Icon Grid -->
      <main class="relative z-10 h-full w-full pt-14 pb-20 px-5 overflow-hidden">
        <div class="grid grid-flow-col grid-rows-6 auto-cols-[96px] gap-3 w-fit">
          @for (app of desktopShortcuts(); track app.id) {
            <button
              type="button"
              (click)="os.openApp(app.id)"
              class="group flex flex-col items-center justify-start gap-1.5 p-2 rounded-xl transition-colors hover:bg-white/10 focus-visible:outline-2"
              [attr.aria-label]="'Open ' + app.name"
            >
              <div
                class="h-12 w-12 rounded-2xl border flex items-center justify-center shadow-sm transition-transform group-hover:scale-105"
                style="background: color-mix(in srgb, var(--os-surface) 88%, transparent); border-color: var(--os-border);"
              >
                <mat-icon class="!text-[24px] !w-6 !h-6" [style.color]="app.accent">
                  {{ app.icon }}
                </mat-icon>
              </div>
              <span
                class="text-[11px] font-medium text-center leading-tight line-clamp-2 drop-shadow-sm"
                style="color: var(--os-text);"
              >
                {{ app.name }}
              </span>
            </button>
          }
        </div>
      </main>

      <!-- Open Floating Windows -->
      @for (win of os.visibleWindows(); track win.windowId) {
        <app-os-window [win]="win">
          @switch (win.appId) {
            @case ('file-manager') {
              <app-file-manager />
            }
            @case ('terminal') {
              <app-zsh-terminal [initialFileId]="win.initialFileId" />
            }
            @case ('js-forge') {
              <app-js-forge />
            }
            @case ('atmos-studio') {
              <app-atmos-studio />
            }
            @case ('theme-studio') {
              <app-theme-studio />
            }
            @case ('system-monitor') {
              <app-system-monitor />
            }
            @default {
              <app-playwright-browser [appId]="win.appId" [initialUrl]="win.initialUrl || ''" />
            }
          }
        </app-os-window>
      }

      <!-- Applications Launcher / Spotlight Overlay -->
      @if (os.launcherOpen()) {
        <div class="fixed inset-0 z-[7000] flex items-center justify-center p-4 sm:p-8">
          <button
            type="button"
            (click)="os.launcherOpen.set(false)"
            aria-label="Close Applications Launcher"
            class="absolute inset-0 w-full h-full backdrop-blur-md"
            style="background: rgba(4, 8, 18, 0.65);"
          ></button>
          <section
            role="dialog"
            aria-modal="true"
            class="relative z-10 w-full max-w-5xl max-h-[82vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
            style="background: var(--os-surface); border-color: var(--os-border);"
            aria-label="Applications Launcher"
          >
            <!-- Search & Categories -->
            <div class="p-4 border-b space-y-3 shrink-0" style="border-color: var(--os-border);">
              <div class="flex items-center gap-3">
                <mat-icon class="!text-[20px] !w-5 !h-5" style="color: var(--os-accent);">search</mat-icon>
                <input
                  type="search"
                  [value]="appSearch()"
                  (input)="appSearch.set($any($event.target).value)"
                  placeholder="Search Playwright web apps, system tools, or enter URL..."
                  aria-label="Search all apps"
                  class="flex-1 bg-transparent text-sm outline-none"
                  style="color: var(--os-text);"
                />
                <button
                  type="button"
                  (click)="os.launcherOpen.set(false)"
                  class="px-2.5 py-1 rounded-lg border text-xs"
                  style="border-color: var(--os-border); color: var(--os-muted);"
                >
                  Esc
                </button>
              </div>

              <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
                @for (cat of categories; track cat) {
                  <button
                    type="button"
                    (click)="selectedCategory.set(cat)"
                    class="px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                    [style.background]="selectedCategory() === cat ? 'var(--os-accent)' : 'var(--os-surface-2)'"
                    [style.color]="selectedCategory() === cat ? 'var(--os-accent-contrast)' : 'var(--os-muted)'"
                  >
                    {{ cat }}
                  </button>
                }
              </div>
            </div>

            <!-- 36-App Grid -->
            <div class="flex-1 overflow-y-auto p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              @for (app of filteredLauncherApps(); track app.id) {
                <button
                  type="button"
                  (click)="os.openApp(app.id)"
                  class="p-3 rounded-xl border text-left transition-all hover:scale-[1.01]"
                  style="background: var(--os-bg); border-color: var(--os-border);"
                >
                  <div class="flex items-center gap-2.5 mb-1.5">
                    <div
                      class="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                      style="background: var(--os-surface-2);"
                    >
                      <mat-icon class="!text-[20px] !w-5 !h-5" [style.color]="app.accent">
                        {{ app.icon }}
                      </mat-icon>
                    </div>
                    <div class="min-w-0">
                      <div class="text-xs font-semibold truncate">{{ app.name }}</div>
                      <div class="text-[11px] truncate" style="color: var(--os-muted);">
                        {{ app.isSystem ? 'System App' : 'Playwright Web' }}
                      </div>
                    </div>
                  </div>
                  <p class="text-[11px] line-clamp-2" style="color: var(--os-muted);">
                    {{ app.description }}
                  </p>
                </button>
              }
            </div>
          </section>
        </div>
      }

      <!-- Bottom Floating Dock -->
      <nav
        class="fixed bottom-3 left-1/2 -translate-x-1/2 z-[5000] h-14 px-3 rounded-2xl border backdrop-blur-md flex items-center gap-2 shadow-xl max-w-[95vw] overflow-x-auto os-surface-transition"
        style="background: color-mix(in srgb, var(--os-surface) 88%, transparent); border-color: var(--os-border);"
        aria-label="OS Dock"
      >
        <button
          type="button"
          (click)="toggleLauncher()"
          class="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-transform hover:scale-110"
          style="background: var(--os-accent); color: var(--os-accent-contrast);"
          aria-label="Toggle All Apps Drawer"
          title="All 36 Apps"
        >
          <mat-icon class="!text-[20px] !w-5 !h-5">grid_view</mat-icon>
        </button>

        <div class="h-6 w-[1px] mx-0.5 shrink-0" style="background: var(--os-border);"></div>

        @for (app of pinnedDockApps(); track app.id) {
          <button
            type="button"
            (click)="os.openApp(app.id)"
            class="relative h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 transition-transform hover:scale-110"
            style="background: var(--os-surface-2); border-color: var(--os-border);"
            [attr.aria-label]="'Dock ' + app.name"
            [title]="app.name"
          >
            <mat-icon class="!text-[20px] !w-5 !h-5" [style.color]="app.accent">{{ app.icon }}</mat-icon>
          </button>
        }

        @if (extraOpenWindows().length > 0) {
          <div class="h-6 w-[1px] mx-0.5 shrink-0" style="background: var(--os-border);"></div>
          @for (w of extraOpenWindows(); track w.windowId) {
            <button
              type="button"
              (click)="os.focusWindow(w.windowId)"
              class="h-10 px-3 rounded-xl border flex items-center gap-2 shrink-0 text-xs font-medium whitespace-nowrap transition-colors"
              [style.background]="os.activeWindowId() === w.windowId ? 'var(--os-accent-soft)' : 'var(--os-surface-2)'"
              [style.border-color]="os.activeWindowId() === w.windowId ? 'var(--os-accent)' : 'var(--os-border)'"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4" [style.color]="iconColorFor(w.appId)">
                {{ iconFor(w.appId) }}
              </mat-icon>
              <span class="max-w-[110px] truncate">{{ w.title }}</span>
            </button>
          }
        }
      </nav>

      <!-- Toast Notifications -->
      <div class="fixed top-14 right-4 z-[8000] space-y-2 pointer-events-none max-w-xs">
        @for (toast of os.toasts(); track toast.id) {
          <div
            class="p-3 rounded-xl border shadow-lg text-xs pointer-events-auto"
            style="background: var(--os-surface); border-color: var(--os-accent); color: var(--os-text);"
          >
            <div class="font-semibold">{{ toast.title }}</div>
            <div class="mt-0.5 truncate" style="color: var(--os-muted);">{{ toast.detail }}</div>
          </div>
        }
      </div>
    </div>
  `,
})
export class DesktopShell {
  readonly os = inject(OsState);
  readonly atmos = inject(AtmosAudio);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly destroyRef = inject(DestroyRef);

  readonly categories = CATEGORIES;
  readonly selectedCategory = signal<'All' | AppCategory>('All');
  readonly appSearch = signal('');
  readonly clockText = signal('06:00');

  readonly desktopShortcuts = computed(() =>
    DESKTOP_SHORTCUT_IDS.map((id) => getAppDefinition(id)).filter((a): a is NonNullable<typeof a> => Boolean(a)),
  );

  readonly pinnedDockApps = computed(() =>
    DOCK_PINNED_IDS.map((id) => getAppDefinition(id)).filter((a): a is NonNullable<typeof a> => Boolean(a)),
  );

  readonly extraOpenWindows = computed(() =>
    this.os.windows().filter((w) => !DOCK_PINNED_IDS.includes(w.appId) || w.minimized),
  );

  readonly filteredLauncherApps = computed(() => {
    const cat = this.selectedCategory();
    const q = this.appSearch().trim().toLowerCase();
    return OS_APPS_CATALOG.filter((app) => {
      if (cat !== 'All' && app.category !== cat) return false;
      if (
        q &&
        !app.name.toLowerCase().includes(q) &&
        !app.description.toLowerCase().includes(q) &&
        !app.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  });

  constructor() {
    if (!this.isBrowser) return;

    const updateClock = () => {
      const now = new Date();
      this.clockText.set(
        now.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}),
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 15000);

    const onKey = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        this.os.launcherOpen.update((v) => !v);
      } else if (ev.key === 'Escape' && this.os.launcherOpen()) {
        this.os.launcherOpen.set(false);
      }
    };
    window.addEventListener('keydown', onKey);

    this.destroyRef.onDestroy(() => {
      clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    });
  }

  toggleLauncher(): void {
    this.os.launcherOpen.update((v) => !v);
  }

  toggleLauncher(): void {
    this.os.launcherOpen.update((v) => !v);
  }

  iconFor(appId: string): string {
    return getAppDefinition(appId)?.icon ?? 'apps';
  }

  iconColorFor(appId: string): string {
    return getAppDefinition(appId)?.accent ?? 'var(--os-accent)';
  }
}
