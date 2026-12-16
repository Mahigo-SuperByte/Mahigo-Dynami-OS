import {ChangeDetectionStrategy, Component, inject, signal} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatIconModule} from '@angular/material/icon';
import {OsState} from '../services/os-state';
import {GEMSTONE_THEMES} from '../data/themes';
import {GemstoneThemeId} from '../models/os-types';

@Component({
  selector: 'app-startup-auth',
  imports: [ReactiveFormsModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="relative min-h-screen w-full overflow-y-auto flex items-center justify-center p-6 os-surface-transition"
      style="background-color: var(--os-bg); color: var(--os-text);"
    >
      <!-- Backdrop mineral artwork with WCAG contrast scrim -->
      <div
        class="pointer-events-none fixed inset-0 bg-cover bg-center opacity-50 transition-opacity duration-500"
        style="background-image: var(--os-wallpaper);"
        aria-hidden="true"
      ></div>
      <div
        class="pointer-events-none fixed inset-0"
        style="background: linear-gradient(135deg, var(--os-scrim), var(--os-bg));"
        aria-hidden="true"
      ></div>

      <!-- Top-right Mode & Theme Quick Switcher -->
      <div class="fixed top-5 right-6 z-20 flex items-center gap-2">
        <button
          type="button"
          (click)="os.toggleColorMode()"
          class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
          style="background: var(--os-surface); border-color: var(--os-border); color: var(--os-text);"
          [attr.aria-label]="os.colorMode() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
        >
          <mat-icon class="!text-[16px] !w-4 !h-4">{{ os.colorMode() === 'dark' ? 'light_mode' : 'dark_mode' }}</mat-icon>
          <span>{{ os.colorMode() === 'dark' ? 'Light Mode' : 'Dark Mode' }}</span>
        </button>
      </div>

      <!-- Central Auth / Account Creation Surface -->
      <main
        class="relative z-10 w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-2xl border overflow-hidden shadow-lg os-surface-transition"
        style="background: var(--os-surface); border-color: var(--os-border);"
      >
        <!-- Left Identity Column -->
        <section
          class="lg:col-span-5 p-8 flex flex-col justify-between border-b lg:border-b-0 lg:border-r"
          style="background: var(--os-surface-2); border-color: var(--os-border);"
        >
          <div>
            <div class="flex items-center gap-3 mb-6">
              <div
                class="h-12 w-12 rounded-xl overflow-hidden border shrink-0 flex items-center justify-center"
                style="border-color: var(--os-border); background: var(--os-bg);"
              >
                <img
                  src="/src/assets/images/avatar_mahigo_os_1797430054694.jpg"
                  alt="Mahigo Dynami OS Crystal Emblem"
                  class="h-full w-full object-cover"
                  referrerpolicy="no-referrer"
                />
              </div>
              <div>
                <h1 class="text-xl font-bold tracking-tight" style="color: var(--os-text);">
                  Mahigo Dynami OS
                </h1>
                <p class="text-xs" style="color: var(--os-muted);">
                  {{ os.activeTheme().name }} Edition · {{ os.colorMode() === 'dark' ? 'Dark' : 'Light' }}
                </p>
              </div>
            </div>

            <p class="text-sm leading-relaxed mb-6" style="color: var(--os-muted);">
              Sign in or create your workspace profile to launch Playwright Chromium web apps,
              WebAssembly Oh My Zsh terminal, File Manager, and Dolby Atmos 7.1.4 spatial audio.
            </p>

            <div class="space-y-3 text-xs" style="color: var(--os-muted);">
              <div class="flex items-center gap-2.5">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]" style="color: var(--os-accent);">travel_explore</mat-icon>
                <span>29+ Live Web Apps via Microsoft Playwright</span>
              </div>
              <div class="flex items-center gap-2.5">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]" style="color: var(--os-accent);">terminal</mat-icon>
                <span>WebAssembly Zsh &amp; Local Script Execution</span>
              </div>
              <div class="flex items-center gap-2.5">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]" style="color: var(--os-accent);">surround_sound</mat-icon>
                <span>Dolby Atmos Spatial Audio Across Every Window</span>
              </div>
              <div class="flex items-center gap-2.5">
                <mat-icon class="!text-[18px] !w-[18px] !h-[18px]" style="color: var(--os-accent);">cloud_done</mat-icon>
                <span>Cloud-Persisted Themes, Files &amp; JS Functions</span>
              </div>
            </div>
          </div>

          <!-- Palette Preview Strip -->
          <div class="mt-8 pt-5 border-t" style="border-color: var(--os-border);">
            <p class="text-xs font-medium mb-2.5" style="color: var(--os-muted);">
              Preview Gemstone Palette
            </p>
            <div class="flex flex-wrap gap-2">
              @for (gem of themes.slice(0, 7); track gem.id) {
                <button
                  type="button"
                  (click)="os.setTheme(gem.id)"
                  class="h-6 w-6 rounded-lg border transition-transform hover:scale-110"
                  [style.background]="gem.swatch"
                  [style.border-color]="os.themeId() === gem.id ? 'var(--os-text)' : 'transparent'"
                  [attr.aria-label]="'Preview ' + gem.name + ' theme'"
                  [title]="gem.name"
                ></button>
              }
            </div>
          </div>
        </section>

        <!-- Right Interactive Auth / Create Account Column -->
        <section class="lg:col-span-7 p-8 flex flex-col justify-center">
          @if (os.needsOnboarding() && os.firebaseUser(); as fbUser) {
            <!-- Step 2: Create Account Profile Form -->
            <div>
              <h2 class="text-2xl font-bold mb-1" style="color: var(--os-text);">
                Create Your OS Account
              </h2>
              <p class="text-sm mb-6" style="color: var(--os-muted);">
                Signed in as {{ fbUser.email }}. Choose your workspace identity and starting crystal.
              </p>

              <form [formGroup]="onboardingForm" (ngSubmit)="submitOnboarding()" class="space-y-4">
                <div>
                  <label for="displayName" class="block text-xs font-medium mb-1.5" style="color: var(--os-muted);">
                    Display Name
                  </label>
                  <input
                    id="displayName"
                    type="text"
                    formControlName="displayName"
                    placeholder="Alex Rivera"
                    class="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none focus:ring-2"
                    style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
                  />
                </div>

                <div>
                  <label for="handle" class="block text-xs font-medium mb-1.5" style="color: var(--os-muted);">
                    Terminal &amp; OS Handle
                  </label>
                  <input
                    id="handle"
                    type="text"
                    formControlName="handle"
                    placeholder="mahigo_architect"
                    class="w-full px-3.5 py-2.5 rounded-xl border text-sm font-mono outline-none focus:ring-2"
                    style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
                  />
                </div>

                <div>
                  <span class="block text-xs font-medium mb-2" style="color: var(--os-muted);">
                    Starting Gemstone Theme
                  </span>
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    @for (gem of themes.slice(0, 8); track gem.id) {
                      <button
                        type="button"
                        (click)="selectOnboardingGem(gem.id)"
                        class="flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium transition-colors"
                        [style.background]="onboardingGem() === gem.id ? 'var(--os-accent-soft)' : 'var(--os-bg)'"
                        [style.border-color]="onboardingGem() === gem.id ? 'var(--os-accent)' : 'var(--os-border)'"
                        style="color: var(--os-text);"
                      >
                        <span class="h-3 w-3 rounded-full shrink-0" [style.background]="gem.swatch"></span>
                        <span class="truncate">{{ gem.name }}</span>
                      </button>
                    }
                  </div>
                </div>

                @if (os.authError()) {
                  <div class="p-3 rounded-xl border text-xs text-red-400 border-red-500/30 bg-red-500/10">
                    {{ os.authError() }}
                  </div>
                }

                <div class="pt-2 flex items-center gap-3">
                  <button
                    type="submit"
                    [disabled]="onboardingForm.invalid || os.authBusy()"
                    class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-opacity disabled:opacity-50"
                    style="background: var(--os-accent); color: var(--os-accent-contrast);"
                  >
                    <mat-icon class="!text-[18px] !w-[18px] !h-[18px]">rocket_launch</mat-icon>
                    <span>{{ os.authBusy() ? 'Creating Workspace...' : 'Create Account & Launch OS' }}</span>
                  </button>

                  <button
                    type="button"
                    (click)="os.signOutUser()"
                    class="px-4 py-2.5 rounded-xl border text-sm font-medium whitespace-nowrap"
                    style="border-color: var(--os-border); color: var(--os-muted);"
                  >
                    Switch Account
                  </button>
                </div>
              </form>
            </div>
          } @else {
            <!-- Step 1: Sign In / Create Account -->
            <div>
              <div
                class="inline-flex items-center gap-1 p-1 rounded-xl border mb-5"
                style="background: var(--os-bg); border-color: var(--os-border);"
              >
                <button
                  type="button"
                  (click)="switchMode('signin')"
                  class="px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors"
                  [style.background]="mode() === 'signin' ? 'var(--os-accent)' : 'transparent'"
                  [style.color]="mode() === 'signin' ? 'var(--os-accent-contrast)' : 'var(--os-muted)'"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  (click)="switchMode('create')"
                  class="px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors"
                  [style.background]="mode() === 'create' ? 'var(--os-accent)' : 'transparent'"
                  [style.color]="mode() === 'create' ? 'var(--os-accent-contrast)' : 'var(--os-muted)'"
                >
                  Create Account
                </button>
              </div>

              @if (mode() === 'signin') {
                <h2 class="text-2xl font-bold mb-1.5" style="color: var(--os-text);">
                  Sign In to Get Started
                </h2>
                <p class="text-sm leading-relaxed mb-5" style="color: var(--os-muted);">
                  Enter your workspace credentials to restore your persisted windows, themes, File Manager vault, and Zsh scripts.
                </p>

                <form [formGroup]="signInForm" (ngSubmit)="submitSignIn()" class="space-y-4">
                  <div>
                    <label for="signinEmail" class="block text-xs font-medium mb-1.5" style="color: var(--os-muted);">
                      Email Address
                    </label>
                    <input
                      id="signinEmail"
                      type="email"
                      formControlName="email"
                      placeholder="you@mahigo.os"
                      autocomplete="email"
                      class="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none focus:ring-2"
                      style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
                    />
                  </div>

                  <div>
                    <label for="signinPassword" class="block text-xs font-medium mb-1.5" style="color: var(--os-muted);">
                      Password
                    </label>
                    <input
                      id="signinPassword"
                      type="password"
                      formControlName="password"
                      placeholder="Minimum 6 characters"
                      autocomplete="current-password"
                      class="w-full px-3.5 py-2.5 rounded-xl border text-sm outline-none focus:ring-2"
                      style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
                    />
                  </div>

                  @if (os.authError()) {
                    <div class="p-3 rounded-xl border text-xs text-red-400 border-red-500/30 bg-red-500/10">
                      {{ os.authError() }}
                    </div>
                  }

                  <button
                    type="submit"
                    [disabled]="signInForm.invalid || os.authBusy()"
                    class="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-sm font-semibold transition-transform active:scale-[0.99] disabled:opacity-50"
                    style="background: var(--os-accent); color: var(--os-accent-contrast);"
                  >
                    <mat-icon class="!text-[19px] !w-5 !h-5">login</mat-icon>
                    <span>{{ os.authBusy() ? 'Signing In...' : 'Sign In' }}</span>
                  </button>
                </form>
              } @else {
                <h2 class="text-2xl font-bold mb-1.5" style="color: var(--os-text);">
                  Create Your Mahigo Account
                </h2>
                <p class="text-sm leading-relaxed mb-5" style="color: var(--os-muted);">
                  Initialize your personal workspace identity, Zsh handle, and starting gemstone palette.
                </p>

                <form [formGroup]="createForm" (ngSubmit)="submitCreateAccount()" class="space-y-3.5">
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label for="createName" class="block text-xs font-medium mb-1" style="color: var(--os-muted);">
                        Display Name
                      </label>
                      <input
                        id="createName"
                        type="text"
                        formControlName="displayName"
                        placeholder="Alex Rivera"
                        class="w-full px-3 py-2 rounded-xl border text-sm outline-none focus:ring-2"
                        style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
                      />
                    </div>
                    <div>
                      <label for="createHandle" class="block text-xs font-medium mb-1" style="color: var(--os-muted);">
                        Zsh Handle
                      </label>
                      <input
                        id="createHandle"
                        type="text"
                        formControlName="handle"
                        placeholder="mahigo_user"
                        class="w-full px-3 py-2 rounded-xl border text-sm font-mono outline-none focus:ring-2"
                        style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
                      />
                    </div>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label for="createEmail" class="block text-xs font-medium mb-1" style="color: var(--os-muted);">
                        Email Address
                      </label>
                      <input
                        id="createEmail"
                        type="email"
                        formControlName="email"
                        placeholder="you@mahigo.os"
                        autocomplete="email"
                        class="w-full px-3 py-2 rounded-xl border text-sm outline-none focus:ring-2"
                        style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
                      />
                    </div>
                    <div>
                      <label for="createPassword" class="block text-xs font-medium mb-1" style="color: var(--os-muted);">
                        Password
                      </label>
                      <input
                        id="createPassword"
                        type="password"
                        formControlName="password"
                        placeholder="Min 6 characters"
                        autocomplete="new-password"
                        class="w-full px-3 py-2 rounded-xl border text-sm outline-none focus:ring-2"
                        style="background: var(--os-bg); border-color: var(--os-border); color: var(--os-text);"
                      />
                    </div>
                  </div>

                  <div>
                    <span class="block text-xs font-medium mb-1.5" style="color: var(--os-muted);">
                      Starting Gemstone Theme
                    </span>
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      @for (gem of themes.slice(0, 8); track gem.id) {
                        <button
                          type="button"
                          (click)="selectOnboardingGem(gem.id)"
                          class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors"
                          [style.background]="onboardingGem() === gem.id ? 'var(--os-accent-soft)' : 'var(--os-bg)'"
                          [style.border-color]="onboardingGem() === gem.id ? 'var(--os-accent)' : 'var(--os-border)'"
                          style="color: var(--os-text);"
                        >
                          <span class="h-3 w-3 rounded-full shrink-0" [style.background]="gem.swatch"></span>
                          <span class="truncate">{{ gem.name }}</span>
                        </button>
                      }
                    </div>
                  </div>

                  @if (os.authError()) {
                    <div class="p-3 rounded-xl border text-xs text-red-400 border-red-500/30 bg-red-500/10">
                      {{ os.authError() }}
                    </div>
                  }

                  <button
                    type="submit"
                    [disabled]="createForm.invalid || os.authBusy()"
                    class="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-sm font-semibold transition-transform active:scale-[0.99] disabled:opacity-50"
                    style="background: var(--os-accent); color: var(--os-accent-contrast);"
                  >
                    <mat-icon class="!text-[19px] !w-5 !h-5">person_add</mat-icon>
                    <span>{{ os.authBusy() ? 'Creating Account...' : 'Create Account & Launch OS' }}</span>
                  </button>
                </form>
              }

              <p class="mt-4 text-xs leading-relaxed" style="color: var(--os-muted);">
                Protected with hashed workspace credentials and isolated Firestore security rules.
              </p>
            </div>
          }
        </section>
      </main>
    </div>
  `,
})
export class StartupAuth {
  readonly os = inject(OsState);
  readonly themes = GEMSTONE_THEMES;
  readonly mode = signal<'signin' | 'create'>('signin');
  readonly onboardingGem = signal<GemstoneThemeId>('azurite');

  readonly signInForm = new FormGroup({
    email: new FormControl('', [Validators.required, Validators.email]),
    password: new FormControl('', [Validators.required, Validators.minLength(6)]),
  });

  readonly createForm = new FormGroup({
    displayName: new FormControl('', [Validators.required, Validators.minLength(1), Validators.maxLength(80)]),
    handle: new FormControl('mahigo_user', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(40),
      Validators.pattern(/^[a-zA-Z0-9_-]+$/),
    ]),
    email: new FormControl('', [Validators.required, Validators.email]),
    password: new FormControl('', [Validators.required, Validators.minLength(6)]),
  });

  readonly onboardingForm = new FormGroup({
    displayName: new FormControl('', [Validators.required, Validators.minLength(1), Validators.maxLength(80)]),
    handle: new FormControl('mahigo_user', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(40),
      Validators.pattern(/^[a-zA-Z0-9_-]+$/),
    ]),
  });

  switchMode(next: 'signin' | 'create'): void {
    this.mode.set(next);
    this.os.authError.set(null);
  }

  selectOnboardingGem(gem: GemstoneThemeId): void {
    this.onboardingGem.set(gem);
    this.os.setTheme(gem);
  }

  async submitSignIn(): Promise<void> {
    if (this.signInForm.invalid) return;
    const raw = this.signInForm.getRawValue();
    await this.os.signInWithEmail(raw.email || '', raw.password || '');
  }

  async submitCreateAccount(): Promise<void> {
    if (this.createForm.invalid) return;
    const raw = this.createForm.getRawValue();
    await this.os.createAccountWithEmail({
      displayName: raw.displayName || 'Mahigo Explorer',
      handle: raw.handle || 'mahigo_user',
      email: raw.email || '',
      password: raw.password || '',
      avatarGem: this.onboardingGem(),
    });
  }

  async submitOnboarding(): Promise<void> {
    if (this.onboardingForm.invalid) return;
    const raw = this.onboardingForm.getRawValue();
    await this.os.completeAccountOnboarding({
      displayName: raw.displayName || 'Mahigo Explorer',
      handle: raw.handle || 'mahigo_user',
      avatarGem: this.onboardingGem(),
    });
  }
}
