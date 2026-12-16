import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {OsState} from '../../core/services/os-state';
import {AtmosAudio} from '../../core/services/atmos-audio';

@Component({
  selector: 'app-system-monitor',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="h-full overflow-y-auto p-5 space-y-5" style="background: var(--os-bg); color: var(--os-text);">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-lg font-bold">System Monitor</h2>
          <p class="text-xs" style="color: var(--os-muted);">Active windows, File Vault, and OS services</p>
        </div>
        <button
          type="button"
          (click)="os.windows.set([])"
          class="px-3 py-1.5 rounded-lg border text-xs font-medium"
          style="border-color: var(--os-border);"
        >
          Close All Windows
        </button>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div class="p-3.5 rounded-xl border" style="background: var(--os-surface); border-color: var(--os-border);">
          <div class="text-xs" style="color: var(--os-muted);">Open Windows</div>
          <div class="text-2xl font-bold tabular-nums mt-1">{{ os.windows().length }}</div>
        </div>
        <div class="p-3.5 rounded-xl border" style="background: var(--os-surface); border-color: var(--os-border);">
          <div class="text-xs" style="color: var(--os-muted);">Vault Files</div>
          <div class="text-2xl font-bold tabular-nums mt-1">{{ os.files().length }}</div>
        </div>
        <div class="p-3.5 rounded-xl border" style="background: var(--os-surface); border-color: var(--os-border);">
          <div class="text-xs" style="color: var(--os-muted);">JS Scripts</div>
          <div class="text-2xl font-bold tabular-nums mt-1">{{ os.scripts().length }}</div>
        </div>
        <div class="p-3.5 rounded-xl border" style="background: var(--os-surface); border-color: var(--os-border);">
          <div class="text-xs" style="color: var(--os-muted);">Atmos Profile</div>
          <div class="text-lg font-bold capitalize mt-1.5">{{ atmos.preset() }}</div>
        </div>
      </div>

      <div class="rounded-xl border overflow-hidden" style="background: var(--os-surface); border-color: var(--os-border);">
        <div class="px-4 py-2.5 border-b text-xs font-semibold" style="border-color: var(--os-border);">
          Running Window Processes
        </div>
        @for (win of os.windows(); track win.windowId) {
          <div class="px-4 py-2.5 border-b flex items-center justify-between text-xs" style="border-color: var(--os-border);">
            <div>
              <span class="font-semibold">{{ win.title }}</span>
              <span class="ml-2 font-mono text-[11px]" style="color: var(--os-muted);">
                {{ win.width }}×{{ win.height }} · z={{ win.zIndex }}
              </span>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                (click)="os.focusWindow(win.windowId)"
                class="px-2 py-1 rounded border text-[11px]"
                style="border-color: var(--os-border);"
              >
                Focus
              </button>
              <button
                type="button"
                (click)="os.closeWindow(win.windowId)"
                class="px-2 py-1 rounded text-[11px] text-red-400 hover:bg-red-500/15"
              >
                Terminate
              </button>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class SystemMonitor {
  readonly os = inject(OsState);
  readonly atmos = inject(AtmosAudio);
}
