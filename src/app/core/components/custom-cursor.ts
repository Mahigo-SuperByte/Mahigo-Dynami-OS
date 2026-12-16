import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  PLATFORM_ID,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {CursorStyle} from '../models/os-types';

@Component({
  selector: 'app-custom-cursor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (enabled() && visible()) {
      <div
        class="pointer-events-none fixed left-0 top-0 z-[99999] will-change-transform"
        [style.transform]="'translate3d(' + x() + 'px, ' + y() + 'px, 0)'"
        aria-hidden="true"
      >
        @if (cursorStyle() === 'crystal') {
          <div
            class="-translate-x-1/2 -translate-y-1/2 transition-transform duration-150 ease-out"
            [class.scale-125]="hoverKind() === 'pointer'"
            [class.scale-90]="pressed()"
          >
            @if (hoverKind() === 'text') {
              <div
                class="h-5 w-[2px] rounded-full shadow-sm"
                style="background: var(--os-accent); box-shadow: 0 0 8px var(--os-accent);"
              ></div>
            } @else {
              <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                <path
                  d="M5 4L13.5 23L16.5 15.5L24 12.5L5 4Z"
                  [attr.fill]="hoverKind() === 'pointer' ? 'var(--os-accent)' : 'var(--os-text)'"
                  [attr.stroke]="'var(--os-bg)'"
                  stroke-width="1.8"
                  stroke-linejoin="round"
                />
                <circle
                  cx="19"
                  cy="19"
                  r="3.2"
                  [attr.fill]="hoverKind() === 'pointer' ? 'var(--os-secondary)' : 'var(--os-accent)'"
                />
              </svg>
            }
          </div>
        } @else if (cursorStyle() === 'orbital') {
          <div
            class="-translate-x-1/2 -translate-y-1/2 flex items-center justify-center transition-transform duration-150"
            [class.scale-125]="hoverKind() === 'pointer'"
            [class.scale-75]="pressed()"
          >
            <div
              class="h-7 w-7 rounded-full border-2 flex items-center justify-center"
              style="border-color: var(--os-accent); background: var(--os-accent-soft);"
            >
              <div class="h-1.5 w-1.5 rounded-full" style="background: var(--os-text);"></div>
            </div>
          </div>
        } @else if (cursorStyle() === 'dot') {
          <div
            class="-translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-150"
            [class.h-6]="hoverKind() === 'pointer'"
            [class.w-6]="hoverKind() === 'pointer'"
            [class.h-3.5]="hoverKind() !== 'pointer'"
            [class.w-3.5]="hoverKind() !== 'pointer'"
            [class.scale-75]="pressed()"
            style="background: var(--os-accent); border: 2px solid var(--os-text);"
          ></div>
        } @else {
          <div
            class="-translate-x-1/2 -translate-y-1/2 relative h-7 w-7 flex items-center justify-center transition-transform duration-150"
            [class.scale-125]="hoverKind() === 'pointer'"
            [class.scale-75]="pressed()"
          >
            <div class="absolute h-6 w-[1.5px]" style="background: var(--os-accent);"></div>
            <div class="absolute w-6 h-[1.5px]" style="background: var(--os-accent);"></div>
            <div class="h-2 w-2 rounded-full" style="background: var(--os-secondary);"></div>
          </div>
        }

        @if (rippleKey() > 0) {
          <div
            class="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 h-8 w-8 rounded-full border animate-ping opacity-40"
            style="border-color: var(--os-accent);"
          ></div>
        }
      </div>
    }
  `,
})
export class CustomCursor {
  readonly enabled = input<boolean>(true);
  readonly cursorStyle = input<CursorStyle>('crystal');

  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly x = signal(-100);
  readonly y = signal(-100);
  readonly visible = signal(false);
  readonly pressed = signal(false);
  readonly hoverKind = signal<'default' | 'pointer' | 'text'>('default');
  readonly rippleKey = signal(0);

  constructor() {
    if (!isPlatformBrowser(this.platformId)) return;

    effect(() => {
      if (this.enabled()) {
        document.documentElement.classList.add('custom-cursor-active');
      } else {
        document.documentElement.classList.remove('custom-cursor-active');
      }
    });

    const onMove = (ev: MouseEvent) => {
      this.x.set(ev.clientX);
      this.y.set(ev.clientY);
      this.visible.set(true);

      const target = ev.target as HTMLElement | null;
      if (!target) {
        this.hoverKind.set('default');
        return;
      }
      if (target.closest('input:not([type="button"]):not([type="submit"]), textarea')) {
        this.hoverKind.set('text');
      } else if (target.closest('button, a, select, [role="button"], [data-cursor="pointer"]')) {
        this.hoverKind.set('pointer');
      } else {
        this.hoverKind.set('default');
      }
    };

    const onDown = () => {
      this.pressed.set(true);
      this.rippleKey.update((k) => k + 1);
      setTimeout(() => this.rippleKey.set(0), 260);
    };

    const onUp = () => this.pressed.set(false);
    const onLeave = () => this.visible.set(false);

    window.addEventListener('mousemove', onMove, {passive: true});
    window.addEventListener('mousedown', onDown, {passive: true});
    window.addEventListener('mouseup', onUp, {passive: true});
    document.addEventListener('mouseleave', onLeave);

    this.destroyRef.onDestroy(() => {
      document.documentElement.classList.remove('custom-cursor-active');
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      document.removeEventListener('mouseleave', onLeave);
    });
  }
}
