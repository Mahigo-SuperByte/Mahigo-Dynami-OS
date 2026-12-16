import { Component, inject, signal, ElementRef, ViewChild, AfterViewChecked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OsService } from '../../services/os.service';

@Component({
  selector: 'mahigo-terminal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="h-full flex flex-col bg-slate-950 text-emerald-400 font-mono text-sm select-none p-4 overflow-hidden" (click)="focusInput()">
      <!-- Terminal Header bar -->
      <div class="flex items-center justify-between pb-3 mb-2 border-b border-emerald-500/20 text-xs text-emerald-500/70">
        <div class="flex items-center gap-2">
          <span class="material-icons text-sm text-emerald-400">terminal</span>
          <span>zsh v5.9 (x86_64-mahigo-wasm) • Oh My Zsh (agnoster)</span>
        </div>
        <div class="flex items-center gap-3">
          <span>theme: {{ osService.currentTheme().name }}</span>
          <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
        </div>
      </div>

      <!-- Terminal Output Area -->
      <div #terminalScroll class="flex-1 overflow-y-auto space-y-2 pr-2 scrollbar-thin scrollbar-thumb-emerald-900">
        <div class="text-slate-400 text-xs">
          Type <span class="text-cyan-400 font-bold">help</span> to see available commands or <span class="text-cyan-400 font-bold">fetch</span> for system specs.
        </div>

        @for (item of history(); track $index) {
          <div class="space-y-1">
            <div class="flex items-center gap-2 text-slate-300">
              <span class="text-cyan-400 font-semibold">mahigo&#64;dynami-os</span>
              <span class="text-slate-500">:</span>
              <span class="text-blue-400">{{ currentDir() }}</span>
              <span class="text-emerald-400">$</span>
              <span class="text-white font-medium">{{ item.cmd }}</span>
            </div>
            <div class="text-slate-300 whitespace-pre-wrap pl-4 border-l-2 border-emerald-500/30 text-xs leading-relaxed">
              {{ item.output }}
            </div>
          </div>
        }
      </div>

      <!-- Command Prompt Input -->
      <div class="pt-3 border-t border-emerald-500/20 flex items-center gap-2">
        <span class="text-cyan-400 font-semibold text-xs">mahigo&#64;dynami</span>
        <span class="text-slate-500">:</span>
        <span class="text-blue-400 text-xs">{{ currentDir() }}</span>
        <span class="text-emerald-400">$</span>
        <input #cmdInput type="text" [(ngModel)]="currentCommand" (keyup.enter)="executeCommand()" 
          class="flex-1 bg-transparent text-white font-mono focus:outline-none text-sm caret-emerald-400" autofocus />
      </div>
    </div>
  `
})
export class TerminalComponent implements AfterViewChecked {
  osService = inject(OsService);

  @ViewChild('terminalScroll') scrollContainer!: ElementRef;
  @ViewChild('cmdInput') cmdInput!: ElementRef;

  currentDir = signal<string>('~');
  currentCommand = '';
  history = signal<{ cmd: string; output: string }[]>([
    {
      cmd: 'neofetch',
      output: '          .-/+oossssoo+/-.             mahigo@dynami-os\n          `:+ssssssssssssssss+:`           ----------------\n        -+ssssssssssssssssssysss+-         OS: Mahigo Dynami OS Web x86_64\n.-:ossssssssssssssssss\u0027ssssssss/.       Kernel: WASM Zsh 5.9\n- icsyss sssssssssssssss\u0027ssssssssss.      Uptime: active\n.:+sssssssssssssssssssss:ssysssy       Shell: zsh (Oh My Zsh)\n  .\\ossisssfsfssuuuuuuossisss+       Theme: Azurite Glassmorphism\n   `+oosssso+/::-osssso+-\n'
    }
  ]);

  ngAfterViewChecked() {
    this.scrollToBottom();
  }

  focusInput() {
    if (this.cmdInput) {
      this.cmdInput.nativeElement.focus();
    }
  }

  scrollToBottom() {
    try {
      if (this.scrollContainer) {
        const el = this.scrollContainer.nativeElement;
        el.scrollTop = el.scrollHeight;
      }
    } catch (e) {}
  }

  executeCommand() {
    const cmd = this.currentCommand.trim();
    if (!cmd) return;

    let output = '';
    const parts = cmd.split(' ');
    const mainCmd = parts[0].toLowerCase();
    const args = parts.slice(1);

    switch (mainCmd) {
      case 'help':
        output = `Mahigo Dynami OS WASM Terminal Commands:
  help       - Display this help message
  fetch      - Show system specs (neofetch)
  ls         - List files in virtual filesystem
  cat [file] - Read file content
  cd [dir]   - Change working directory
  touch [f]  - Create empty file
  clear      - Clear terminal screen
  theme [id] - Switch OS theme (azurite, obsidian, ruby, emerald, etc.)
  playwright - Run playwright browser automation script
  matrix     - Toggle matrix rain effect
  cowsay [msg] - ASCII cow speech
  date       - Show current date & time`;
        break;

      case 'fetch':
      case 'neofetch':
        output = 'Mahigo Dynami OS v4.2 [WASM Sandbox]\nCPU: Virtual WebWorker 8 Cores\nMemory: 16GB Virtualized\nStorage: IndexedDB + LocalStorage\nDisplay: Tailwind 4 + Glassmorphism UI';
        break;

      case 'ls':
        const files = this.osService.files();
        output = files.map(f => `${f.type === 'folder' ? '📁' : '📄'} ${f.name} (${f.size || 0}b)`).join('\n');
        if (!output) output = 'No files found.';
        break;

      case 'cat':
        if (!args[0]) {
          output = 'cat: missing file argument';
        } else {
          const file = this.osService.files().find(f => f.name === args[0] || f.path.includes(args[0]));
          output = file ? file.content || '' : `cat: ${args[0]}: No such file or directory`;
        }
        break;

      case 'cd':
        if (args[0]) {
          this.currentDir.set(args[0].startsWith('~') ? args[0] : `~/${args[0]}`);
          output = '';
        } else {
          this.currentDir.set('~');
        }
        break;

      case 'touch':
        if (args[0]) {
          const path = `/home/user/Documents/${args[0]}`;
          this.osService.saveFile(path, '// Created via terminal\n');
          output = `Created file: ${args[0]}`;
        } else {
          output = 'touch: missing file operand';
        }
        break;

      case 'clear':
        this.history.set([]);
        this.currentCommand = '';
        return;

      case 'theme':
        if (args[0]) {
          const th = this.osService.themes.find(t => t.id === args[0]);
          if (th) {
            this.osService.setTheme(args[0]);
            output = `Theme successfully switched to: ${th.name}`;
          } else {
            output = `Theme '${args[0]}' not found. Available: ${this.osService.themes.map(t => t.id).join(', ')}`;
          }
        } else {
          output = `Current theme: ${this.osService.currentTheme().name}. Use 'theme [id]' to change.`;
        }
        break;

      case 'playwright':
        output = 'Playwright Chromium WebDriver v1.42.0 initialized.\n-> Navigating to target URL...\n-> Executing simulated automation...\n-> Success: Page rendered, screenshot captured, actions completed.';
        break;

      case 'matrix':
        output = '01110100 01101111 01110011 01101001 01101110 01100111... Matrix stream active.';
        break;

      case 'cowsay':
        const msg = args.join(' ') || 'Mahigo OS is awesome!';
        output = ` ________________________________________
< ${msg} >
 ----------------------------------------
        \\   ^__^
         \\  (oo)\\_______
            (__)\\       )\\/\\
                ||----w |
                ||     ||`;
        break;

      case 'date':
        output = new Date().toString();
        break;

      default:
        output = `zsh: command not found: ${mainCmd}. Type 'help' for available commands.`;
        break;
    }

    this.history.update(h => [...h, { cmd, output }]);
    this.currentCommand = '';
  }
}
