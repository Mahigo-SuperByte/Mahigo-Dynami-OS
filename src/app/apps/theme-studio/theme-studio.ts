import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {OsState} from '../../core/services/os-state';
import {GEMSTONE_THEMES} from '../../core/data/themes';
import {CursorStyle} from '../../core/models/os-types';

const CURSOR_STYLES: {id: CursorStyle; label: string; desc: string}[] = [
  {id: 'crystal', label: 'Crystal Facet', desc: 'Gemstone pointer with adaptive hover accent'},
  {id: 'orbital', label: 'Orbital Ring', desc: 'Circular ring reticle with core dot'},
  {id: 'dot', label: 'Minimal Dot', desc: 'Clean precision dot expanding on hover'},
  {id: 'crosshair', label: 'Crosshair', desc: 'Technical studio reticle'},
];

@Component({
  selector: 'app-theme-studio',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="h-full overflow-y-auto p-5 space-y-6 os-surface-transition" style="background: var(--os-bg); color: var(--os-text);">
      <!-- Mode & Cursor Controls -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-bold">Gemstone Themes &amp; Custom Cursor</h2>
          <p class="text-xs" style="color: var(--os-muted);">
            14 mineral palettes with smooth dark/light transitions and cloud persistence
          </p>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            (click)="os.toggleColorMode()"
            class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold"
            style="background: var(--os-surface); border-color: var(--os-border);"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4" style="color: var(--os-accent);">
              {{ os.colorMode() === 'dark' ? 'light_mode' : 'dark_mode' }}
            </mat-icon>
            <span>{{ os.colorMode() === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode' }}</span>
          </button>

          <button
            type="button"
            (click)="os.toggleCursor()"
            class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold"
            [style.border-color]="os.cursorEnabled() ? 'var(--os-accent)' : 'var(--os-border)'"
            [style.background]="os.cursorEnabled() ? 'var(--os-accent-soft)' : 'var(--os-surface)'"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4">near_me</mat-icon>
            <span>Custom Cursor: {{ os.cursorEnabled() ? 'ON' : 'OFF' }}</span>
          </button>
        </div>
      </div>

      <!-- 14 Gemstone Palettes Grid -->
      <div>
        <h3 class="text-xs font-semibold mb-2.5" style="color: var(--os-muted);">
          Gemstone Color Palettes (Active: {{ os.activeTheme().name }})
        </h3>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
          @for (gem of themes; track gem.id) {
            <button
              type="button"
              (click)="os.setTheme(gem.id)"
              class="p-3 rounded-xl border text-left transition-all"
              [style.background]="os.themeId() === gem.id ? 'var(--os-accent-soft)' : 'var(--os-surface)'"
              [style.border-color]="os.themeId() === gem.id ? 'var(--os-accent)' : 'var(--os-border)'"
            >
              <div class="flex items-center justify-between gap-2 mb-1.5">
                <span class="text-xs font-semibold">{{ gem.name }}</span>
                <span
                  class="h-4 w-4 rounded-full border shrink-0"
                  [style.background]="gem.swatch"
                  style="border-color: rgba(255,255,255,0.25);"
                ></span>
              </div>
              <p class="text-[11px] line-clamp-2" style="color: var(--os-muted);">{{ gem.mineralNote }}</p>
            </button>
          }
        </div>
      </div>

      <!-- Custom Cursor Designer -->
      <div>
        <h3 class="text-xs font-semibold mb-2.5" style="color: var(--os-muted);">Custom Desktop Cursor Style</h3>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          @for (c of cursorStyles; track c.id) {
            <button
              type="button"
              (click)="os.setCursorStyle(c.id)"
              class="p-3 rounded-xl border text-left transition-colors"
              [style.background]="os.cursorStyle() === c.id ? 'var(--os-accent-soft)' : 'var(--os-surface)'"
              [style.border-color]="os.cursorStyle() === c.id ? 'var(--os-accent)' : 'var(--os-border)'"
            >
              <div class="text-xs font-semibold">{{ c.label }}</div>
              <div class="text-[11px] mt-1" style="color: var(--os-muted);">{{ c.desc }}</div>
            </button>
          }
        </div>
      </div>
    </div>
  `,
})
export class ThemeStudio {
  readonly os = inject(OsState);
  readonly themes = GEMSTONE_THEMES;
  readonly cursorStyles = CURSOR_STYLES;
}
