import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {MatIconModule} from '@angular/material/icon';
import {animate} from 'motion';
import {OsWindowState} from '../models/os-types';
import {OsState} from '../services/os-state';
import {getAppDefinition} from '../data/apps-catalog';

@Component({
  selector: 'app-os-window',
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:resize)': 'onViewportResize()',
  },
  template: `
    <section
      #winEl
      [attr.data-window-id]="win().windowId"
      (mousedown)="os.focusWindow(win().windowId)"
      class="fixed flex flex-col overflow-hidden border shadow-xl os-surface-transition"
      [class.rounded-2xl]="!win().maximized"
      [class.rounded-none]="win().maximized"
      [style.left.px]="effectiveLeft()"
      [style.top.px]="effectiveTop()"
      [style.width]="effectiveWidth()"
      [style.height]="effectiveHeight()"
      [style.z-index]="win().zIndex"
      [style.background]="'var(--os-surface)'"
      [style.border-color]="isActive() ? 'var(--os-accent)' : 'var(--os-border)'"
      [attr.aria-label]="win().title + ' window'"
    >
      <!-- Custom Window Titlebar & Controls -->
      <header
        (mousedown)="startDrag($event)"
        (dblclick)="os.toggleMaximizeWindow(win().windowId)"
        class="h-10 px-3 flex items-center justify-between gap-3 border-b select-none shrink-0"
        style="background: var(--os-surface-2); border-color: var(--os-border);"
        data-cursor="grab"
      >
        <div class="flex items-center gap-2 min-w-0">
          <mat-icon
            class="!text-[17px] !w-[17px] !h-[17px] shrink-0"
            [style.color]="appAccent()"
          >
            {{ appIcon() }}
          </mat-icon>
          <span class="text-xs font-semibold truncate" style="color: var(--os-text);">
            {{ win().title }}
          </span>
        </div>

        <!-- Custom Gemstone Window Controls -->
        <div class="flex items-center gap-1.5 shrink-0" (mousedown)="$event.stopPropagation()">
          <button
            type="button"
            (click)="os.togglePinWindow(win().windowId)"
            class="h-6 w-6 rounded-md flex items-center justify-center transition-colors hover:bg-white/10"
            [style.color]="win().pinned ? 'var(--os-accent)' : 'var(--os-muted)'"
            [attr.aria-label]="'Pin ' + win().title + ' on top'"
            title="Pin always on top"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">push_pin</mat-icon>
          </button>

          <button
            type="button"
            (click)="os.minimizeWindow(win().windowId)"
            class="h-6 w-6 rounded-md flex items-center justify-center transition-colors hover:bg-white/10"
            style="color: var(--os-muted);"
            [attr.aria-label]="'Minimize ' + win().title"
            title="Minimize"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">remove</mat-icon>
          </button>

          <button
            type="button"
            (click)="os.toggleMaximizeWindow(win().windowId)"
            class="h-6 w-6 rounded-md flex items-center justify-center transition-colors hover:bg-white/10"
            style="color: var(--os-muted);"
            [attr.aria-label]="(win().maximized ? 'Restore ' : 'Maximize ') + win().title"
            [title]="win().maximized ? 'Restore' : 'Maximize'"
          >
            <mat-icon class="!text-[14px] !w-3.5 !h-3.5">
              {{ win().maximized ? 'filter_none' : 'crop_square' }}
            </mat-icon>
          </button>

          <button
            type="button"
            (click)="os.closeWindow(win().windowId)"
            class="h-6 w-6 rounded-md flex items-center justify-center transition-colors hover:bg-red-500/20 hover:text-red-400"
            style="color: var(--os-muted);"
            [attr.aria-label]="'Close ' + win().title"
            title="Close"
          >
            <mat-icon class="!text-[15px] !w-[15px] !h-[15px]">close</mat-icon>
          </button>
        </div>
      </header>

      <!-- Window Body -->
      <div class="flex-1 min-h-0 overflow-hidden relative flex flex-col">
        <ng-content />
      </div>

      <!-- Resize Handle -->
      @if (!win().maximized) {
        <button
          type="button"
          (mousedown)="startResize($event)"
          class="absolute bottom-0 right-0 h-4 w-4 cursor-se-resize opacity-50 hover:opacity-100 flex items-end justify-end p-0.5"
          [attr.aria-label]="'Resize ' + win().title"
          title="Drag to resize"
        >
          <span class="block h-2 w-2 border-r-2 border-b-2" style="border-color: var(--os-accent);"></span>
        </button>
      }
    </section>
  `,
})
export class OsWindow implements AfterViewInit {
  readonly win = input.required<OsWindowState>();
  readonly os = inject(OsState);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly winEl = viewChild<ElementRef<HTMLElement>>('winEl');
  readonly viewportWidth = signal<number>(this.isBrowser ? window.innerWidth : 1440);

  onViewportResize(): void {
    if (this.isBrowser) {
      this.viewportWidth.set(window.innerWidth);
    }
  }

  effectiveLeft(): number {
    if (this.viewportWidth() < 768) return 8;
    return this.win().maximized ? 0 : this.win().x;
  }

  effectiveTop(): number {
    if (this.viewportWidth() < 768) return 48;
    return this.win().maximized ? 44 : this.win().y;
  }

  effectiveWidth(): string {
    const vw = this.viewportWidth();
    if (vw < 768) return `${Math.max(280, vw - 16)}px`;
    if (this.win().maximized) return '100vw';
    return `${Math.min(this.win().width, Math.max(360, vw - this.win().x - 8))}px`;
  }

  effectiveHeight(): string {
    if (this.viewportWidth() < 768) return 'calc(100dvh - 124px)';
    return this.win().maximized ? 'calc(100vh - 108px)' : `${this.win().height}px`;
  }

  ngAfterViewInit(): void {
    if (!this.isBrowser) return;
    const el = this.winEl()?.nativeElement;
    if (el) {
      animate(
        el,
        {opacity: [0, 1], scale: [0.95, 1]},
        {duration: 0.2, ease: 'easeOut'},
      );
    }
  }

  isActive(): boolean {
    return this.os.activeWindowId() === this.win().windowId;
  }

  appIcon(): string {
    return getAppDefinition(this.win().appId)?.icon ?? 'apps';
  }

  appAccent(): string {
    return getAppDefinition(this.win().appId)?.accent ?? 'var(--os-accent)';
  }

  startDrag(ev: MouseEvent): void {
    if (!this.isBrowser || this.win().maximized || ev.button !== 0) return;
    ev.preventDefault();
    this.os.focusWindow(this.win().windowId);

    const startX = ev.clientX;
    const startY = ev.clientY;
    const initX = this.win().x;
    const initY = this.win().y;

    const onMove = (moveEv: MouseEvent) => {
      const nextX = Math.max(0, Math.min(window.innerWidth - 160, initX + (moveEv.clientX - startX)));
      const nextY = Math.max(44, Math.min(window.innerHeight - 100, initY + (moveEv.clientY - startY)));
      this.os.updateWindowGeometry(this.win().windowId, {x: nextX, y: nextY});
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  startResize(ev: MouseEvent): void {
    if (!this.isBrowser || ev.button !== 0) return;
    ev.preventDefault();
    ev.stopPropagation();

    const startX = ev.clientX;
    const startY = ev.clientY;
    const initW = this.win().width;
    const initH = this.win().height;

    const onMove = (moveEv: MouseEvent) => {
      const width = Math.max(360, Math.min(window.innerWidth - this.win().x - 8, initW + (moveEv.clientX - startX)));
      const height = Math.max(280, Math.min(window.innerHeight - this.win().y - 68, initH + (moveEv.clientY - startY)));
      this.os.updateWindowGeometry(this.win().windowId, {width, height});
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }
}
