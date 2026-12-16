import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {OsState} from '../../core/services/os-state';
import {AtmosAudio} from '../../core/services/atmos-audio';
import {GemstoneThemeId, OsFolder} from '../../core/models/os-types';
import {GEMSTONE_THEMES} from '../../core/data/themes';
import {
  OH_MY_ZSH_PLUGINS,
  OH_MY_ZSH_THEMES,
  getAutosuggestion,
  runWasmBenchmark,
  tokenizeZshInput,
} from './wasm-zsh-engine';

interface TerminalLine {
  id: string;
  prompt?: string;
  text: string;
  kind: 'cmd' | 'out' | 'success' | 'error';
}

@Component({
  selector: 'app-zsh-terminal',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="h-full flex flex-col font-mono text-xs overflow-hidden transition-colors duration-300"
      [style.background]="activeZshTheme().bg"
      [style.color]="activeZshTheme().fg"
    >
      <!-- Terminal Header Controls -->
      <div
        class="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style="border-color: rgba(255,255,255,0.10); background: rgba(0,0,0,0.22);"
      >
        <div class="flex items-center gap-2">
          <span class="font-semibold">zsh (WASM · Oh My Zsh)</span>
          <span class="opacity-60">·</span>
          <span class="opacity-80">{{ cwd() }}</span>
        </div>

        <div class="flex items-center gap-2">
          <label for="zshThemeSelect" class="sr-only">Terminal Theme</label>
          <select
            id="zshThemeSelect"
            [value]="os.terminalTheme()"
            (change)="os.terminalTheme.set($any($event.target).value)"
            class="px-2 py-1 rounded-md border text-[11px] outline-none"
            style="background: rgba(0,0,0,0.35); border-color: rgba(255,255,255,0.15); color: inherit;"
          >
            @for (t of zshThemes; track t.id) {
              <option [value]="t.id" class="bg-slate-900 text-white">{{ t.name }}</option>
            }
          </select>

          <button
            type="button"
            (click)="runLocalScript('mahigo_diag.zsh')"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium"
            [style.background]="activeZshTheme().promptPrimary"
            style="color: #ffffff;"
          >
            <mat-icon class="!text-[13px] !w-3.5 !h-3.5">play_arrow</mat-icon>
            <span>Run Diag</span>
          </button>
        </div>
      </div>

      <!-- Output Buffer -->
      <div
        #scrollBox
        tabindex="0"
        role="region"
        aria-label="Terminal output and prompt area"
        (click)="focusInput()"
        (keydown.enter)="focusInput()"
        class="flex-1 overflow-y-auto p-3.5 space-y-1.5 leading-relaxed outline-none"
      >
        @for (line of lines(); track line.id) {
          <div class="whitespace-pre-wrap break-words">
            @if (line.prompt) {
              <span class="font-semibold mr-2" [style.color]="activeZshTheme().promptPrimary">{{ line.prompt }}</span>
            }
            <span
              [style.color]="
                line.kind === 'error'
                  ? activeZshTheme().syntaxError
                  : line.kind === 'success'
                    ? activeZshTheme().syntaxCmd
                    : activeZshTheme().fg
              "
            >
              {{ line.text }}
            </span>
          </div>
        }

        <!-- Active Oh My Zsh Prompt + Syntax-Highlighted Input -->
        <div class="flex items-start gap-2 pt-1">
          <div class="shrink-0 flex items-center gap-1.5 select-none">
            <span
              class="px-1.5 py-0.5 rounded text-[11px] font-semibold"
              [style.background]="activeZshTheme().promptPrimary"
              style="color: #ffffff;"
            >
              {{ userHandle() }}@mahigo
            </span>
            <span class="font-semibold" [style.color]="activeZshTheme().promptSecondary">
              {{ cwd() }}
            </span>
            <span [style.color]="activeZshTheme().promptAccent">git:(main)</span>
            <span class="font-bold" [style.color]="activeZshTheme().syntaxCmd">❯</span>
          </div>

          <div class="relative flex-1 min-w-0 min-h-[22px] leading-[22px]">
            <!-- Syntax Highlight + Autosuggestion Visual Layer -->
            <div class="pointer-events-none whitespace-pre-wrap break-all min-h-[22px] leading-[22px]" aria-hidden="true">
              <span
                [style.color]="tokens().validCmd ? activeZshTheme().syntaxCmd : activeZshTheme().syntaxError"
              >{{ tokens().cmd }}</span><span [style.color]="activeZshTheme().syntaxArg">{{ tokens().rest }}</span><span class="opacity-40">{{ suggestion() }}</span>
            </div>

            <input
              #cmdInput
              type="text"
              [value]="currentInput()"
              (input)="currentInput.set($any($event.target).value)"
              (keydown)="onKeyDown($event)"
              aria-label="Zsh terminal command input"
              autocomplete="off"
              spellcheck="false"
              class="absolute inset-0 w-full min-h-[22px] leading-[22px] bg-transparent text-transparent caret-current outline-none"
              [style.caret-color]="activeZshTheme().promptAccent"
            />
          </div>
        </div>
      </div>

      <!-- Quick Local Scripts Bar -->
      <div
        class="px-3 py-1.5 border-t flex items-center gap-2 overflow-x-auto text-[11px] shrink-0"
        style="border-color: rgba(255,255,255,0.10); background: rgba(0,0,0,0.18);"
      >
        <span class="opacity-65 shrink-0">Plugins: {{ pluginsLabel }}</span>
        <span class="opacity-40">|</span>
        <span class="opacity-65 shrink-0">Local Scripts:</span>
        @for (scriptFile of executableFiles(); track scriptFile.id) {
          <button
            type="button"
            (click)="runLocalScript(scriptFile.name)"
            class="px-2 py-0.5 rounded border whitespace-nowrap shrink-0 hover:opacity-90"
            style="border-color: rgba(255,255,255,0.18);"
          >
            ./{{ scriptFile.name }}
          </button>
        }
      </div>
    </div>
  `,
})
export class ZshTerminal {
  readonly initialFileId = input<string | undefined>(undefined);
  readonly os = inject(OsState);
  private readonly atmos = inject(AtmosAudio);

  private readonly cmdInput = viewChild<ElementRef<HTMLInputElement>>('cmdInput');
  private readonly scrollBox = viewChild<ElementRef<HTMLDivElement>>('scrollBox');

  readonly zshThemes = OH_MY_ZSH_THEMES;
  readonly pluginsLabel = OH_MY_ZSH_PLUGINS.slice(0, 4).join(', ');

  readonly cwd = signal<string>('~');
  readonly currentInput = signal<string>('');
  readonly history = signal<string[]>([
    'omz plugin list',
    'wasm-bench 30',
    './mahigo_diag.zsh',
  ]);
  readonly historyIdx = signal<number>(-1);
  readonly lines = signal<TerminalLine[]>([
    {
      id: 'boot_1',
      text: 'Mahigo Dynami Zsh 5.9 (wasm32-mahigo-posix) · Oh My Zsh enabled',
      kind: 'success',
    },
    {
      id: 'boot_2',
      text: `Plugins active: ${OH_MY_ZSH_PLUGINS.join(', ')}`,
      kind: 'out',
    },
    {
      id: 'boot_3',
      text: 'Type "help", "omz theme <name>", "wasm-bench 32", "js <code...>", or "./<script>"',
      kind: 'out',
    },
  ]);

  readonly activeZshTheme = computed(
    () => OH_MY_ZSH_THEMES.find((t) => t.id === this.os.terminalTheme()) ?? OH_MY_ZSH_THEMES[0],
  );

  readonly userHandle = computed(() => this.os.userProfile()?.handle || 'mahigo');

  readonly executableFiles = computed(() => this.os.files().filter((f) => f.isExecutable));

  readonly tokens = computed(() => tokenizeZshInput(this.currentInput()));

  readonly suggestion = computed(() =>
    getAutosuggestion(
      this.currentInput(),
      this.history(),
      this.executableFiles().map((f) => f.name),
    ),
  );

  constructor() {
    setTimeout(() => {
      const fId = this.initialFileId();
      if (fId) {
        const found = this.os.files().find((f) => f.id === fId);
        if (found) void this.runLocalScript(found.name);
      }
    }, 120);
  }

  focusInput(): void {
    this.cmdInput()?.nativeElement.focus();
  }

  async onKeyDown(ev: KeyboardEvent): Promise<void> {
    if (ev.key === 'Tab' || (ev.key === 'ArrowRight' && this.suggestion())) {
      const sug = this.suggestion();
      if (sug) {
        ev.preventDefault();
        this.currentInput.update((v) => v + sug);
      }
      return;
    }

    if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      const hist = this.history();
      if (!hist.length) return;
      const nextIdx = this.historyIdx() < 0 ? hist.length - 1 : Math.max(0, this.historyIdx() - 1);
      this.historyIdx.set(nextIdx);
      this.currentInput.set(hist[nextIdx]);
      return;
    }

    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      const hist = this.history();
      if (this.historyIdx() < 0) return;
      const nextIdx = this.historyIdx() + 1;
      if (nextIdx >= hist.length) {
        this.historyIdx.set(-1);
        this.currentInput.set('');
      } else {
        this.historyIdx.set(nextIdx);
        this.currentInput.set(hist[nextIdx]);
      }
      return;
    }

    if (ev.ctrlKey && ev.key.toLowerCase() === 'l') {
      ev.preventDefault();
      this.lines.set([]);
      return;
    }

    if (ev.key === 'Enter') {
      ev.preventDefault();
      const raw = this.currentInput().trim();
      this.currentInput.set('');
      this.historyIdx.set(-1);
      if (!raw) return;
      this.history.update((h) => [...h, raw]);
      await this.executeCommand(raw);
    }
  }

  private pushLine(text: string, kind: TerminalLine['kind'] = 'out', prompt?: string): void {
    this.lines.update((list) => [
      ...list.slice(-180),
      {id: `ln_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, prompt, text, kind},
    ]);
    setTimeout(() => {
      const el = this.scrollBox()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 10);
  }

  async runLocalScript(fileName: string): Promise<void> {
    await this.executeCommand(`./${fileName}`);
  }

  async executeCommand(raw: string): Promise<void> {
    this.pushLine(raw, 'cmd', `${this.userHandle()}@mahigo ${this.cwd()} ❯`);
    const parts = raw.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
    const cmd = parts[0] ?? '';
    const args = parts.slice(1).map((a) => a.replace(/^['"]|['"]$/g, ''));

    if (cmd === 'clear') {
      this.lines.set([]);
      return;
    }

    if (cmd === 'help') {
      this.pushLine(
        [
          'Commands:',
          '  ls [folder]        List files in File Manager',
          '  cd <folder>        Change virtual folder (~, Downloads, Scripts, Documents, Imported)',
          '  cat <file>         Print file contents',
          '  touch <file>       Create file in current folder',
          '  rm <file>          Delete file',
          '  ./<script>         Run local .js or .zsh script from File Manager',
          '  js <expression>    Execute live JavaScript against MahigoOS API',
          '  wasm-bench [n]     Run compiled WebAssembly Fibonacci benchmark',
          '  omz theme <name>   Switch Oh My Zsh theme',
          '  omz plugin list    List active Oh My Zsh plugins',
          '  theme <gemstone>   Switch OS gemstone theme (azurite, ruby, emerald, ...)',
          '  mode <dark|light>  Switch OS dark/light mode',
          '  open <appId>       Launch OS or Playwright web app',
          '  atmos <sweep|preset> Control Dolby Atmos 7.1.4 spatial audio',
        ].join('\n'),
      );
      return;
    }

    if (cmd === 'pwd') {
      this.pushLine(this.cwd() === '~' ? `/home/${this.userHandle()}` : `/home/${this.userHandle()}/${this.cwd()}`);
      return;
    }

    if (cmd === 'whoami') {
      this.pushLine(this.userHandle());
      return;
    }

    if (cmd === 'uname') {
      this.pushLine('Mahigo-Dynami-OS 2026.12 wasm32-zsh-5.9 x86_64 Playwright-Chromium DolbyAtmos-7.1.4');
      return;
    }

    if (cmd === 'date') {
      this.pushLine(new Date().toString());
      return;
    }

    if (cmd === 'env') {
      this.pushLine(
        `USER=${this.userHandle()}\nTHEME=${this.os.themeId()}\nCOLOR_MODE=${this.os.colorMode()}\nZSH_THEME=${this.os.terminalTheme()}\nATMOS_PRESET=${this.atmos.preset()}`,
      );
      return;
    }

    if (cmd === 'history') {
      this.pushLine(this.history().map((h, i) => `  ${i + 1}  ${h}`).join('\n'));
      return;
    }

    if (cmd === 'echo') {
      const expanded = args
        .join(' ')
        .replace(/\$USER/g, this.userHandle())
        .replace(/\$THEME/g, this.os.themeId())
        .replace(/\$COLOR_MODE/g, this.os.colorMode());
      this.pushLine(expanded);
      return;
    }

    if (cmd === 'cd') {
      const target = args[0] || '~';
      if (target === '~' || target === '/') {
        this.cwd.set('~');
        return;
      }
      const valid = ['Downloads', 'Documents', 'Scripts', 'Media', 'Browser Captures', 'Imported'];
      const match = valid.find((v) => v.toLowerCase() === target.toLowerCase());
      if (match) {
        this.cwd.set(match);
      } else {
        this.pushLine(`cd: no such directory: ${target}`, 'error');
      }
      return;
    }

    if (cmd === 'ls') {
      const filterFolder = args[0] || (this.cwd() === '~' ? null : this.cwd());
      const items = filterFolder
        ? this.os.files().filter((f) => f.folder.toLowerCase() === filterFolder.toLowerCase())
        : this.os.files();
      if (!items.length) {
        this.pushLine('(empty)');
        return;
      }
      this.pushLine(
        items
          .map((f) => `${f.isExecutable ? '-rwxr-xr-x' : '-rw-r--r--'}  ${String(f.size).padStart(7)}  ${f.folder.padEnd(16)}  ${f.name}`)
          .join('\n'),
      );
      return;
    }

    if (cmd === 'cat') {
      const name = args[0];
      const f = this.os.files().find((item) => item.name === name);
      if (!f) {
        this.pushLine(`cat: ${name}: No such file`, 'error');
        return;
      }
      this.pushLine(f.contentText);
      return;
    }

    if (cmd === 'touch') {
      const name = args[0];
      if (!name) {
        this.pushLine('touch: missing file operand', 'error');
        return;
      }
      const folder: OsFolder = this.cwd() === '~' ? 'Documents' : (this.cwd() as OsFolder);
      await this.os.addFile({
        name,
        folder,
        mimeType: name.endsWith('.js') ? 'application/javascript' : 'text/plain',
        size: 0,
        sourceApp: 'Zsh Terminal',
        contentText: '',
      });
      this.pushLine(`Created ${name} in ${folder}`, 'success');
      return;
    }

    if (cmd === 'rm') {
      const name = args[0];
      const f = this.os.files().find((item) => item.name === name);
      if (!f) {
        this.pushLine(`rm: cannot remove '${name}': No such file`, 'error');
        return;
      }
      await this.os.deleteFile(f.id);
      this.pushLine(`Removed ${name}`, 'success');
      return;
    }

    if (cmd === 'wasm-bench') {
      const n = Number(args[0] || 30);
      const res = await runWasmBenchmark(n);
      this.pushLine(`WASM fib(${res.n}) = ${res.value} (${res.ms} ms)`, 'success');
      this.atmos.playSpatialTone('notify');
      return;
    }

    if (cmd === 'omz') {
      if (args[0] === 'plugin' && args[1] === 'list') {
        this.pushLine(OH_MY_ZSH_PLUGINS.join('  '), 'success');
        return;
      }
      if (args[0] === 'theme') {
        const name = args[1];
        const found = OH_MY_ZSH_THEMES.find((t) => t.id === name);
        if (found) {
          this.os.terminalTheme.set(found.id);
          this.pushLine(`Switched Oh My Zsh theme -> ${found.name}`, 'success');
        } else {
          this.pushLine(`Available themes: ${OH_MY_ZSH_THEMES.map((t) => t.id).join(', ')}`, 'out');
        }
        return;
      }
      this.pushLine('Usage: omz [theme <id> | plugin list]', 'out');
      return;
    }

    if (cmd === 'theme') {
      const gem = args[0] as GemstoneThemeId;
      if (GEMSTONE_THEMES.some((g) => g.id === gem)) {
        this.os.setTheme(gem);
        this.pushLine(`OS gemstone palette -> ${gem}`, 'success');
      } else {
        this.pushLine(`Available gems: ${GEMSTONE_THEMES.map((g) => g.id).join(', ')}`, 'out');
      }
      return;
    }

    if (cmd === 'mode') {
      if (args[0] === 'dark' || args[0] === 'light') {
        this.os.setColorMode(args[0]);
        this.pushLine(`Color mode -> ${args[0]}`, 'success');
      } else {
        this.pushLine('Usage: mode <dark|light>', 'error');
      }
      return;
    }

    if (cmd === 'open') {
      const appId = args[0];
      if (!appId) {
        this.pushLine('Usage: open <appId>', 'error');
        return;
      }
      const winId = this.os.openApp(appId);
      if (winId) {
        this.pushLine(`Launched ${appId}`, 'success');
      } else {
        this.pushLine(`Unknown app '${appId}'`, 'error');
      }
      return;
    }

    if (cmd === 'atmos') {
      if (args[0] === 'sweep') {
        this.atmos.playSpatialSweepTest();
        this.pushLine('Playing 7.1.4 Dolby Atmos spatial speaker sweep...', 'success');
      } else if (args[0] === 'chime') {
        this.atmos.playSpatialTone('download');
        this.pushLine('Played spatial Atmos harmonic chime.', 'success');
      } else if (args[0]) {
        this.atmos.setPreset(args[0] as 'cinema' | 'music' | 'gaming' | 'voice' | 'studio' | 'bypass');
        this.pushLine(`Dolby Atmos preset -> ${args[0]}`, 'success');
      } else {
        this.pushLine(`Atmos active=${this.atmos.enabled()} preset=${this.atmos.preset()}`);
      }
      return;
    }

    if (cmd === 'js') {
      const code = raw.slice(2).trim();
      const res = this.os.executeDynamicJs(code);
      if (res.ok) {
        this.pushLine(res.output, 'success');
      } else {
        this.pushLine(res.error, 'error');
      }
      return;
    }

    // Run local script: ./name.js | ./name.zsh | zsh name.zsh | node name.js | source name.zsh
    const scriptTarget = cmd.startsWith('./')
      ? cmd.slice(2)
      : cmd === 'node' || cmd === 'zsh' || cmd === 'sh' || cmd === 'source'
        ? args[0]
        : null;

    if (scriptTarget) {
      const file = this.os.files().find((f) => f.name === scriptTarget);
      if (!file) {
        this.pushLine(`zsh: no such file: ${scriptTarget}`, 'error');
        return;
      }
      if (file.name.endsWith('.js')) {
        const res = this.os.executeDynamicJs(file.contentText);
        if (res.ok) {
          this.pushLine(`[node/js] ${res.output}`, 'success');
        } else {
          this.pushLine(`[node/js error] ${res.error}`, 'error');
        }
        return;
      }
      // Execute .zsh / .sh line-by-line
      const scriptLines = file.contentText
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#'));
      for (const sLine of scriptLines) {
        await this.executeCommand(sLine);
      }
      return;
    }

    this.pushLine(`zsh: command not found: ${cmd}. Try "help".`, 'error');
    this.atmos.playSpatialTone('error');
  }
}
