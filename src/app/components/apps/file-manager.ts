import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OsService, VFile } from '../../services/os.service';

@Component({
  selector: 'mahigo-file-manager',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="h-full flex flex-col bg-slate-900/90 text-slate-100 select-none">
      <!-- Toolbar -->
      <div class="flex items-center justify-between px-4 py-3 border-b border-cyan-500/20 bg-slate-950/60">
        <div class="flex items-center gap-2">
          <button (click)="currentPath.set('/home/user/Documents')" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-cyan-300 transition flex items-center gap-1">
            <span class="material-icons text-sm">folder</span> Documents
          </button>
          <button (click)="currentPath.set('/home/user/Downloads')" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-cyan-300 transition flex items-center gap-1">
            <span class="material-icons text-sm">download</span> Downloads
          </button>
        </div>
        <div class="flex items-center gap-2">
          <label class="cursor-pointer px-3 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-medium shadow transition flex items-center gap-1">
            <span class="material-icons text-sm">upload_file</span> Import File
            <input type="file" (change)="onFileImport($event)" class="hidden" />
          </label>
          <button (click)="newFileName.set('untitled.txt'); showNewModal.set(true)" class="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-medium shadow transition flex items-center gap-1">
            <span class="material-icons text-sm">note_add</span> New File
          </button>
        </div>
      </div>

      <!-- Path Breadcrumb -->
      <div class="px-4 py-2 bg-slate-950/30 border-b border-slate-800 text-xs text-slate-400 flex items-center gap-2 font-mono">
        <span class="material-icons text-xs text-cyan-400">home</span>
        <span>{{ currentPath() }}</span>
      </div>

      <!-- Main Grid / List -->
      <div class="flex-1 overflow-y-auto p-4 grid grid-cols-4 gap-4 auto-rows-max">
        @for (file of filteredFiles(); track file.path) {
          <div (dblclick)="openFile(file)" class="flex flex-col items-center p-3 rounded-2xl bg-slate-800/40 hover:bg-cyan-950/40 border border-slate-700/50 hover:border-cyan-500/40 transition cursor-pointer group text-center">
            <div class="w-12 h-12 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center mb-2 group-hover:scale-110 transition shadow-inner">
              <span class="material-icons text-2xl">
                {{ file.name.endsWith('.js') ? 'code' : file.name.endsWith('.md') ? 'article' : 'description' }}
              </span>
            </div>
            <div class="text-xs font-medium text-slate-200 truncate w-full">{{ file.name }}</div>
            <div class="text-[10px] text-slate-500 mt-1">{{ (file.size || 0) }} bytes</div>
          </div>
        }
      </div>

      <!-- File Editor Modal -->
      @if (selectedFile()) {
        <div class="absolute inset-0 z-20 bg-slate-950/80 backdrop-blur-md flex flex-col p-6">
          <div class="flex items-center justify-between mb-4">
            <div class="flex items-center gap-2">
              <span class="material-icons text-cyan-400">edit_note</span>
              <h3 class="font-bold text-slate-100">{{ selectedFile()?.name }}</h3>
            </div>
            <div class="flex items-center gap-2">
              <button (click)="downloadFile(selectedFile()!)" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-lg text-xs font-medium transition flex items-center gap-1">
                <span class="material-icons text-sm">download</span> Download
              </button>
              <button (click)="saveCurrentFile()" class="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg text-xs font-medium shadow transition">
                Save
              </button>
              <button (click)="selectedFile.set(null)" class="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition">
                <span class="material-icons">close</span>
              </button>
            </div>
          </div>
          <textarea [(ngModel)]="fileContentBuffer" class="flex-1 w-full bg-slate-950 border border-cyan-500/30 rounded-2xl p-4 font-mono text-sm text-cyan-100 focus:outline-none focus:border-cyan-400 resize-none shadow-inner"></textarea>
        </div>
      }

      <!-- New File Modal -->
      @if (showNewModal()) {
        <div class="absolute inset-0 z-20 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div class="w-full max-w-sm bg-slate-900 border border-cyan-500/40 rounded-2xl p-6 shadow-2xl">
            <h3 class="font-bold text-lg text-cyan-200 mb-4">Create New File</h3>
            <input type="text" [(ngModel)]="newFileName" placeholder="filename.txt" class="w-full bg-slate-950 border border-cyan-500/30 rounded-xl px-4 py-2 text-sm text-slate-100 mb-4 focus:outline-none focus:border-cyan-400" />
            <div class="flex justify-end gap-2">
              <button (click)="showNewModal.set(false)" class="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs rounded-xl transition">Cancel</button>
              <button (click)="createNewFile()" class="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-medium rounded-xl transition">Create</button>
            </div>
          </div>
        </div>
      }
    </div>
  `
})
export class FileManagerComponent {
  osService = inject(OsService);

  currentPath = signal<string>('/home/user/Documents');
  selectedFile = signal<VFile | null>(null);
  fileContentBuffer = '';
  showNewModal = signal<boolean>(false);
  newFileName = signal<string>('untitled.txt');

  filteredFiles = () => {
    return this.osService.files();
  };

  openFile(file: VFile) {
    this.selectedFile.set(file);
    this.fileContentBuffer = file.content || '';
  }

  saveCurrentFile() {
    const f = this.selectedFile();
    if (f) {
      this.osService.saveFile(f.path, this.fileContentBuffer);
      this.selectedFile.set(null);
    }
  }

  downloadFile(file: VFile) {
    const blob = new Blob([file.content || ''], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    a.click();
    URL.revokeObjectURL(url);
    this.osService.addNotification('File Downloaded', `Downloaded ${file.name} to local machine.`);
  }

  onFileImport(event: any) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e: any) => {
      const content = e.target.result;
      const path = `/home/user/Downloads/${file.name}`;
      this.osService.saveFile(path, content);
    };
    reader.readAsText(file);
  }

  createNewFile() {
    const name = this.newFileName().trim();
    if (!name) return;
    const path = `/home/user/Documents/${name}`;
    this.osService.saveFile(path, '// New file content\n');
    this.showNewModal.set(false);
  }
}
