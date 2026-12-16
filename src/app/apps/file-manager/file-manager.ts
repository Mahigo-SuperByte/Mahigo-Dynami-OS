import {ChangeDetectionStrategy, Component, computed, inject, signal} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {OsState} from '../../core/services/os-state';
import {AtmosAudio} from '../../core/services/atmos-audio';
import {OsFileRecord, OsFolder} from '../../core/models/os-types';

const FOLDERS: ('All' | OsFolder)[] = [
  'All',
  'Downloads',
  'Browser Captures',
  'Scripts',
  'Documents',
  'Media',
  'Imported',
];

@Component({
  selector: 'app-file-manager',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="h-full flex flex-col sm:flex-row overflow-hidden"
      style="background: var(--os-bg); color: var(--os-text);"
      (dragover)="onDragOver($event)"
      (dragleave)="dragOver.set(false)"
      (drop)="onDrop($event)"
    >
      <!-- Sidebar Folders -->
      <aside
        class="w-full sm:w-52 shrink-0 border-b sm:border-b-0 sm:border-r p-3 flex sm:flex-col gap-1 overflow-x-auto"
        style="background: var(--os-surface); border-color: var(--os-border);"
      >
        <div class="hidden sm:block px-2 py-1.5 text-xs font-semibold" style="color: var(--os-muted);">
          Locations
        </div>
        @for (folder of folders; track folder) {
          <button
            type="button"
            (click)="selectedFolder.set(folder)"
            class="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
            [style.background]="selectedFolder() === folder ? 'var(--os-accent-soft)' : 'transparent'"
            [style.color]="selectedFolder() === folder ? 'var(--os-text)' : 'var(--os-muted)'"
          >
            <span class="flex items-center gap-2">
              <mat-icon class="!text-[16px] !w-4 !h-4" style="color: var(--os-accent);">
                {{ folderIcon(folder) }}
              </mat-icon>
              <span>{{ folder }}</span>
            </span>
            <span class="tabular-nums text-[11px] opacity-75">{{ countFor(folder) }}</span>
          </button>
        }
      </aside>

      <!-- Main File Workspace -->
      <div class="flex-1 min-w-0 flex flex-col overflow-hidden">
        <!-- Toolbar -->
        <div
          class="p-3 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
          style="background: var(--os-surface); border-color: var(--os-border);"
        >
          <div class="relative flex-1 min-w-[180px] max-w-xs">
            <mat-icon
              class="!text-[16px] !w-4 !h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style="color: var(--os-muted);"
            >
              search
            </mat-icon>
            <input
              type="search"
              [value]="searchQuery()"
              (input)="searchQuery.set($any($event.target).value)"
              placeholder="Search files..."
              aria-label="Search files"
              class="w-full pl-9 pr-3 py-1.5 rounded-lg border text-xs outline-none"
              style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
            />
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <label
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
              style="background: var(--os-surface-2); border-color: var(--os-border); color: var(--os-text);"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4" style="color: var(--os-accent);">upload_file</mat-icon>
              <span>Import from System</span>
              <input type="file" multiple class="hidden" (change)="onSystemImport($event)" />
            </label>

            <button
              type="button"
              (click)="createNewScriptOrDoc()"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap"
              style="background: var(--os-accent); color: var(--os-accent-contrast);"
            >
              <mat-icon class="!text-[16px] !w-4 !h-4">note_add</mat-icon>
              <span>New File</span>
            </button>
          </div>
        </div>

        @if (dragOver()) {
          <div
            class="m-3 p-4 rounded-xl border-2 border-dashed text-center text-xs font-medium"
            style="border-color: var(--os-accent); background: var(--os-accent-soft); color: var(--os-text);"
          >
            Drop files from your computer to import into Mahigo File Manager
          </div>
        }

        <!-- Split File List + Preview/Editor -->
        <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <!-- File List -->
          <div class="lg:col-span-7 overflow-y-auto border-b lg:border-b-0 lg:border-r" style="border-color: var(--os-border);">
            @if (filteredFiles().length === 0) {
              <div class="p-8 text-center">
                <mat-icon class="!text-[36px] !w-9 !h-9 mb-2" style="color: var(--os-muted);">folder_off</mat-icon>
                <p class="text-sm font-medium mb-1">No files in {{ selectedFolder() }}</p>
                <p class="text-xs mb-4" style="color: var(--os-muted);">
                  Download files from any Playwright app or import files from your computer.
                </p>
              </div>
            } @else {
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b text-[11px]" style="border-color: var(--os-border); color: var(--os-muted);">
                    <th class="py-2 px-3 font-medium">Name</th>
                    <th class="py-2 px-3 font-medium">Source</th>
                    <th class="py-2 px-3 font-medium text-right">Size</th>
                    <th class="py-2 px-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (file of filteredFiles(); track file.id) {
                    <tr
                      (click)="selectFile(file)"
                      class="border-b text-xs transition-colors"
                      [style.background]="selectedFile()?.id === file.id ? 'var(--os-accent-soft)' : 'transparent'"
                      [style.border-color]="'var(--os-border)'"
                      data-cursor="pointer"
                    >
                      <td class="py-2.5 px-3">
                        <div class="flex items-center gap-2 min-w-0">
                          <mat-icon class="!text-[16px] !w-4 !h-4 shrink-0" style="color: var(--os-accent);">
                            {{ file.isExecutable ? 'code' : 'description' }}
                          </mat-icon>
                          <div class="min-w-0">
                            <div class="font-medium truncate max-w-[180px]">{{ file.name }}</div>
                            <div class="text-[11px]" style="color: var(--os-muted);">{{ file.folder }}</div>
                          </div>
                        </div>
                      </td>
                      <td class="py-2.5 px-3 truncate max-w-[110px]" style="color: var(--os-muted);">
                        {{ file.sourceApp }}
                      </td>
                      <td class="py-2.5 px-3 text-right tabular-nums" style="color: var(--os-muted);">
                        {{ formatBytes(file.size) }}
                      </td>
                      <td class="py-2.5 px-3 text-right" (click)="$event.stopPropagation()">
                        <div class="inline-flex items-center gap-1">
                          <button
                            type="button"
                            (click)="exportToSystem(file)"
                            class="p-1 rounded hover:bg-white/10"
                            [attr.aria-label]="'Export ' + file.name + ' to system'"
                            title="Export to System File Manager"
                          >
                            <mat-icon class="!text-[15px] !w-3.5 !h-3.5">download</mat-icon>
                          </button>
                          <button
                            type="button"
                            (click)="os.deleteFile(file.id)"
                            class="p-1 rounded hover:bg-red-500/20 text-red-400"
                            [attr.aria-label]="'Delete ' + file.name"
                            title="Delete"
                          >
                            <mat-icon class="!text-[15px] !w-3.5 !h-3.5">delete</mat-icon>
                          </button>
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            }
          </div>

          <!-- File Inspector & Editor -->
          <div class="lg:col-span-5 flex flex-col overflow-hidden" style="background: var(--os-surface);">
            @if (selectedFile(); as file) {
              <div class="p-3 border-b flex items-center justify-between gap-2" style="border-color: var(--os-border);">
                <div class="min-w-0">
                  <div class="text-xs font-semibold truncate">{{ file.name }}</div>
                  <div class="text-[11px]" style="color: var(--os-muted);">
                    {{ file.mimeType }} · {{ formatBytes(file.size) }}
                  </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  @if (file.isExecutable) {
                    <button
                      type="button"
                      (click)="runInTerminal(file)"
                      class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold"
                      style="background: var(--os-accent); color: var(--os-accent-contrast);"
                    >
                      <mat-icon class="!text-[14px] !w-3.5 !h-3.5">play_arrow</mat-icon>
                      <span>Run</span>
                    </button>
                  }
                  <button
                    type="button"
                    (click)="saveEditedContent()"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium"
                    style="border-color: var(--os-border);"
                  >
                    <mat-icon class="!text-[14px] !w-3.5 !h-3.5">save</mat-icon>
                    <span>Save</span>
                  </button>
                </div>
              </div>

              <textarea
                [value]="editorDraft()"
                (input)="editorDraft.set($any($event.target).value)"
                aria-label="File content editor"
                class="flex-1 w-full p-3 text-xs font-mono leading-relaxed resize-none outline-none"
                style="background: var(--os-bg); color: var(--os-text);"
              ></textarea>
            } @else {
              <div class="flex-1 flex flex-col items-center justify-center p-6 text-center" style="color: var(--os-muted);">
                <mat-icon class="!text-[32px] !w-8 !h-8 mb-2 opacity-60">preview</mat-icon>
                <p class="text-xs">Select a file to inspect, edit, export, or execute.</p>
              </div>
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class FileManager {
  readonly os = inject(OsState);
  private readonly atmos = inject(AtmosAudio);
  readonly folders = FOLDERS;

  readonly selectedFolder = signal<'All' | OsFolder>('All');
  readonly searchQuery = signal('');
  readonly selectedFileId = signal<string | null>(null);
  readonly editorDraft = signal('');
  readonly dragOver = signal(false);

  readonly filteredFiles = computed(() => {
    const folder = this.selectedFolder();
    const q = this.searchQuery().trim().toLowerCase();
    return this.os.files().filter((f) => {
      if (folder !== 'All' && f.folder !== folder) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.sourceApp.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  readonly selectedFile = computed<OsFileRecord | null>(() => {
    const id = this.selectedFileId();
    const list = this.os.files();
    const filtered = this.filteredFiles();
    return list.find((f) => f.id === id) ?? (filtered.length > 0 ? filtered[0] : null);
  });

  constructor() {
    const first = this.os.files()[0];
    if (first) {
      this.selectedFileId.set(first.id);
      this.editorDraft.set(first.contentText);
    }
  }

  folderIcon(folder: 'All' | OsFolder): string {
    switch (folder) {
      case 'All':
        return 'inventory_2';
      case 'Downloads':
        return 'download';
      case 'Browser Captures':
        return 'screenshot_monitor';
      case 'Scripts':
        return 'terminal';
      case 'Documents':
        return 'description';
      case 'Media':
        return 'perm_media';
      case 'Imported':
        return 'drive_folder_upload';
    }
  }

  countFor(folder: 'All' | OsFolder): number {
    if (folder === 'All') return this.os.files().length;
    return this.os.files().filter((f) => f.folder === folder).length;
  }

  selectFile(file: OsFileRecord): void {
    this.selectedFileId.set(file.id);
    this.editorDraft.set(file.contentText);
    this.atmos.playSpatialTone('click');
  }

  async saveEditedContent(): Promise<void> {
    const file = this.selectedFile();
    if (!file) return;
    await this.os.updateFileContent(file.id, this.editorDraft());
    this.os.notify('Saved', `${file.name} updated.`, 'success');
  }

  async createNewScriptOrDoc(): Promise<void> {
    const num = this.os.files().length + 1;
    const isScript = this.selectedFolder() === 'Scripts';
    const created = await this.os.addFile({
      name: isScript ? `custom_script_${num}.js` : `note_${num}.md`,
      folder: isScript ? 'Scripts' : 'Documents',
      mimeType: isScript ? 'application/javascript' : 'text/markdown',
      size: 64,
      sourceApp: 'File Manager',
      contentText: isScript
        ? `// Run me from Terminal or Dynami JS Forge\nMahigoOS.notify('Hello', 'Running custom script #${num}');\nreturn 'OK';`
        : `# Note ${num}\nCreated inside Mahigo Dynami OS File Manager.`,
    });
    this.selectFile(created);
  }

  async onSystemImport(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    if (!input.files?.length) return;
    await this.importFileList(input.files);
    input.value = '';
  }

  onDragOver(ev: DragEvent): void {
    ev.preventDefault();
    this.dragOver.set(true);
  }

  async onDrop(ev: DragEvent): Promise<void> {
    ev.preventDefault();
    this.dragOver.set(false);
    if (ev.dataTransfer?.files?.length) {
      await this.importFileList(ev.dataTransfer.files);
    }
  }

  private async importFileList(fileList: FileList): Promise<void> {
    for (const file of Array.from(fileList)) {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      const base64Content = btoa(binary);
      try {
        const res = await fetch('/api/files/import', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            folder: 'Imported',
            base64Content,
            sourceApp: 'System Import',
          }),
        });
        const meta = await res.json();
        const created = await this.os.addFile({
          name: meta.name || file.name,
          folder: 'Imported',
          mimeType: meta.mimeType || file.type || 'application/octet-stream',
          size: meta.size ?? file.size,
          sourceApp: 'System Import',
          contentText: meta.contentText || '',
          serverFileId: meta.serverFileId,
          isExecutable: meta.isExecutable,
        });
        this.selectFile(created);
      } catch {
        const text = await file.text().catch(() => '[Binary file]');
        await this.os.addFile({
          name: file.name,
          folder: 'Imported',
          mimeType: file.type || 'text/plain',
          size: file.size,
          sourceApp: 'System Import',
          contentText: text.slice(0, 45000),
        });
      }
    }
  }

  exportToSystem(file: OsFileRecord): void {
    if (file.serverFileId) {
      const a = document.createElement('a');
      a.href = `/api/files/download/${encodeURIComponent(file.serverFileId)}`;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } else {
      const blob = new Blob([file.contentText], {type: file.mimeType || 'text/plain'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
    this.atmos.playSpatialTone('download');
  }

  runInTerminal(file: OsFileRecord): void {
    if (file.name.endsWith('.js')) {
      const result = this.os.executeDynamicJs(file.contentText);
      if (result.ok) {
        this.os.notify(`Executed ${file.name}`, result.output, 'success');
      } else {
        this.os.notify(`Error in ${file.name}`, result.error, 'error');
      }
    } else {
      this.os.openApp('terminal', {initialFileId: file.id});
    }
  }

  formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}
