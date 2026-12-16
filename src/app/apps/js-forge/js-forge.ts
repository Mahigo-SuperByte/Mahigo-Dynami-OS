import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {OsState} from '../../core/services/os-state';
import {AtmosAudio} from '../../core/services/atmos-audio';
import {DynamicScriptRecord, ScriptKind} from '../../core/models/os-types';

const SNIPPETS = [
  {
    label: 'Cycle Random Gemstone',
    code: `const gems = ['azurite', 'ruby', 'emerald', 'amethyst', 'sapphire', 'topaz'];\nconst pick = gems[Math.floor(Math.random() * gems.length)];\nMahigoOS.theme.set(pick);\nMahigoOS.atmos.play('download');\nreturn 'Active gemstone -> ' + pick;`,
  },
  {
    label: 'Open 3 Productivity Apps',
    code: `MahigoOS.window.open('perplexity');\nMahigoOS.window.open('wolfram-alpha');\nMahigoOS.window.open('file-manager');\nreturn 'Opened 3 windows!';`,
  },
  {
    label: 'Atmos 7.1.4 Spatial Sweep',
    code: `MahigoOS.atmos.setPreset('cinema');\nMahigoOS.atmos.sweep();\nreturn 'Sweeping all 12 Dolby Atmos channels';`,
  },
  {
    label: 'Generate Report File',
    code: `const summary = { apps: MahigoOS.apps.length, files: MahigoOS.fs.list().length, theme: MahigoOS.theme.current() };\nMahigoOS.fs.write('os_report.json', JSON.stringify(summary, null, 2), 'Documents');\nreturn summary;`,
  },
];

@Component({
  selector: 'app-js-forge',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="h-full flex flex-col sm:flex-row overflow-hidden" style="background: var(--os-bg); color: var(--os-text);">
      <!-- Saved Scripts Library -->
      <aside
        class="w-full sm:w-60 shrink-0 border-b sm:border-b-0 sm:border-r p-3 flex flex-col gap-2 overflow-y-auto"
        style="background: var(--os-surface); border-color: var(--os-border);"
      >
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold" style="color: var(--os-muted);">Dynamic Functions</span>
          <button
            type="button"
            (click)="newScript()"
            class="p-1 rounded hover:bg-white/10"
            aria-label="New dynamic script"
            title="New Script"
          >
            <mat-icon class="!text-[16px] !w-4 !h-4" style="color: var(--os-accent);">add</mat-icon>
          </button>
        </div>

        @for (scr of os.scripts(); track scr.id) {
          <button
            type="button"
            (click)="loadScript(scr)"
            class="text-left p-2.5 rounded-xl border transition-colors"
            [style.background]="activeId() === scr.id ? 'var(--os-accent-soft)' : 'var(--os-bg)'"
            [style.border-color]="activeId() === scr.id ? 'var(--os-accent)' : 'var(--os-border)'"
          >
            <div class="text-xs font-semibold truncate">{{ scr.name }}</div>
            <div class="text-[11px] truncate mt-0.5" style="color: var(--os-muted);">
              {{ scr.kind }}
            </div>
          </button>
        }

        <div class="pt-3 mt-2 border-t space-y-1.5" style="border-color: var(--os-border);">
          <div class="text-[11px] font-semibold" style="color: var(--os-muted);">Quick Snippets</div>
          @for (snip of snippets; track snip.label) {
            <button
              type="button"
              (click)="applySnippet(snip.label, snip.code)"
              class="w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] border hover:opacity-90"
              style="border-color: var(--os-border); color: var(--os-text);"
            >
              {{ snip.label }}
            </button>
          }
        </div>
      </aside>

      <!-- Editor + Live Output -->
      <div class="flex-1 min-w-0 flex flex-col overflow-hidden">
        <div
          class="p-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
          style="background: var(--os-surface); border-color: var(--os-border);"
        >
          <div class="flex items-center gap-2 flex-1 min-w-[200px]">
            <input
              type="text"
              [value]="nameDraft()"
              (input)="nameDraft.set($any($event.target).value)"
              placeholder="Function name..."
              aria-label="Script name"
              class="px-3 py-1.5 rounded-lg border text-xs font-semibold outline-none flex-1 max-w-xs"
              style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
            />
            <select
              [value]="kindDraft()"
              (change)="kindDraft.set($any($event.target).value)"
              aria-label="Script kind"
              class="px-2.5 py-1.5 rounded-lg border text-xs outline-none"
              style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
            >
              <option value="js-function">js-function</option>
              <option value="playwright-auto">playwright-auto</option>
              <option value="zsh-script">zsh-script</option>
            </select>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <button
              type="button"
              (click)="saveCurrent()"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap"
              style="border-color: var(--os-border);"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">save</mat-icon>
              <span>Save</span>
            </button>

            <button
              type="button"
              (click)="runCurrent()"
              class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap"
              style="background: var(--os-accent); color: var(--os-accent-contrast);"
            >
              <mat-icon class="!text-[15px] !w-4 !h-4">bolt</mat-icon>
              <span>Execute Live</span>
            </button>
          </div>
        </div>

        <textarea
          [value]="codeDraft()"
          (input)="codeDraft.set($any($event.target).value)"
          aria-label="Dynamic JS function code editor"
          spellcheck="false"
          class="flex-1 w-full p-4 font-mono text-xs leading-relaxed resize-none outline-none"
          style="background: var(--os-bg); color: var(--os-text);"
        ></textarea>

        <div
          class="h-36 shrink-0 border-t p-3 overflow-y-auto font-mono text-xs"
          style="background: var(--os-surface); border-color: var(--os-border);"
        >
          <div class="text-[11px] font-semibold mb-1" style="color: var(--os-muted);">
            Execution Output (MahigoOS Runtime)
          </div>
          <pre
            class="whitespace-pre-wrap break-words"
            [class.text-red-400]="outputError()"
          >{{ outputText() }}</pre>
        </div>
      </div>
    </div>
  `,
})
export class JsForge {
  readonly os = inject(OsState);
  private readonly atmos = inject(AtmosAudio);
  readonly snippets = SNIPPETS;

  readonly activeId = signal<string | undefined>(undefined);
  readonly nameDraft = signal('Dynamic Function');
  readonly kindDraft = signal<ScriptKind>('js-function');
  readonly codeDraft = signal(SNIPPETS[0].code);
  readonly outputText = signal('Ready. Use MahigoOS.theme, MahigoOS.window, MahigoOS.fs, MahigoOS.atmos.');
  readonly outputError = signal(false);

  constructor() {
    const first = this.os.scripts()[0];
    if (first) this.loadScript(first);
  }

  loadScript(scr: DynamicScriptRecord): void {
    this.activeId.set(scr.id);
    this.nameDraft.set(scr.name);
    this.kindDraft.set(scr.kind);
    this.codeDraft.set(scr.code);
  }

  newScript(): void {
    this.activeId.set(undefined);
    this.nameDraft.set('Custom JS Function');
    this.kindDraft.set('js-function');
    this.codeDraft.set(`// Infinite dynamic JS function\nreturn MahigoOS.apps.length + ' apps available';`);
  }

  applySnippet(label: string, code: string): void {
    this.activeId.set(undefined);
    this.nameDraft.set(label);
    this.kindDraft.set('js-function');
    this.codeDraft.set(code);
  }

  async saveCurrent(): Promise<void> {
    const saved = await this.os.saveScript({
      id: this.activeId(),
      name: this.nameDraft(),
      kind: this.kindDraft(),
      description: 'Saved from Dynami JS Forge',
      code: this.codeDraft(),
    });
    this.activeId.set(saved.id);
    this.os.notify('Function Saved', saved.name, 'success');
  }

  async runCurrent(): Promise<void> {
    if (this.kindDraft() === 'playwright-auto') {
      const sessionId = this.os.activeBrowserSessionId();
      if (!sessionId) {
        this.outputError.set(true);
        this.outputText.set('Open a Playwright Browser / Web App window first to run playwright-auto scripts.');
        return;
      }
      try {
        const res = await fetch(`/api/browser/session/${encodeURIComponent(sessionId)}/automate`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({code: this.codeDraft(), appName: 'Dynami JS Forge'}),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Automation failed');
        for (const f of data.savedFiles || []) {
          await this.os.addFile({
            name: f.name,
            folder: f.folder || 'Downloads',
            mimeType: f.mimeType,
            size: f.size,
            sourceApp: f.sourceApp,
            contentText: f.contentText,
            serverFileId: f.serverFileId,
            isExecutable: f.isExecutable,
          });
        }
        this.outputError.set(false);
        this.outputText.set([...(data.logs || []), `Result: ${JSON.stringify(data.result)}`].join('\n'));
      } catch (err) {
        this.outputError.set(true);
        this.outputText.set(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    const res = this.os.executeDynamicJs(this.codeDraft());
    if (res.ok) {
      this.outputError.set(false);
      this.outputText.set(res.output);
      this.atmos.playSpatialTone('notify');
    } else {
      this.outputError.set(true);
      this.outputText.set(res.error);
      this.atmos.playSpatialTone('error');
    }
  }
}
