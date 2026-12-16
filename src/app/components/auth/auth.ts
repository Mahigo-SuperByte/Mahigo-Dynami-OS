import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OsService, UserAccount } from '../../services/os.service';

@Component({
  selector: 'mahigo-auth',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-br from-slate-950 via-blue-950 to-black p-4 select-none">
      <!-- Background glowing grid and ambient orbs -->
      <div class="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.1)_0,transparent_70%)] pointer-events-none"></div>
      <div class="absolute w-[500px] h-[500px] bg-cyan-500/10 rounded-full blur-3xl -top-32 -left-32 pointer-events-none animate-pulse"></div>
      <div class="absolute w-[500px] h-[500px] bg-blue-600/10 rounded-full blur-3xl -bottom-32 -right-32 pointer-events-none animate-pulse" style="animation-delay: 1s;"></div>

      <div class="relative w-full max-w-md bg-slate-900/85 backdrop-blur-2xl border border-cyan-500/30 rounded-3xl p-8 shadow-[0_0_50px_rgba(6,182,212,0.15)] text-slate-100">
        <!-- Header -->
        <div class="text-center mb-8">
          <div class="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-tr from-blue-600 to-cyan-400 text-white shadow-lg shadow-cyan-500/30 mb-4 text-3xl font-bold tracking-wider">
            MD
          </div>
          <h1 class="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-cyan-300 via-sky-200 to-white bg-clip-text text-transparent">
            Mahigo Dynami OS
          </h1>
          <p class="text-sm text-cyan-300/70 mt-1">Infinite Dynamic Web Operating System</p>
        </div>

        @if (isCreating()) {
          <!-- Create Account Form -->
          <div class="space-y-4">
            <h2 class="text-lg font-semibold text-cyan-200 flex items-center gap-2">
              <span class="material-icons text-cyan-400">person_add</span> Create New Account
            </h2>
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 mb-1">Username</label>
              <input type="text" [(ngModel)]="regUsername" placeholder="e.g. alex" 
                class="w-full bg-slate-950/60 border border-cyan-500/30 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-cyan-400 transition" />
            </div>
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 mb-1">Display Name</label>
              <input type="text" [(ngModel)]="regName" placeholder="e.g. Alex Morgan" 
                class="w-full bg-slate-950/60 border border-cyan-500/30 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-cyan-400 transition" />
            </div>
            <div>
              <label class="block text-xs uppercase tracking-wider text-slate-400 mb-1">Preferred Theme</label>
              <select [(ngModel)]="regTheme" class="w-full bg-slate-950/60 border border-cyan-500/30 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-cyan-400 transition">
                @for (t of osService.themes; track t.id) {
                  <option [value]="t.id">{{ t.name }}</option>
                }
              </select>
            </div>
            @if (errorMsg()) {
              <p class="text-rose-400 text-xs text-center">{{ errorMsg() }}</p>
            }
            <div class="flex gap-3 pt-2">
              <button (click)="isCreating.set(false); errorMsg.set('')" class="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium py-3 rounded-xl transition">
                Back to Sign In
              </button>
              <button (click)="handleRegister()" class="flex-1 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-semibold py-3 rounded-xl shadow-lg shadow-cyan-500/20 transition">
                Create & Boot
              </button>
            </div>
          </div>
        } @else {
          <!-- Sign In Selection / Input -->
          <div class="space-y-5">
            <h2 class="text-sm font-medium text-slate-300">Select Account or Sign In</h2>
            
            @if (savedAccounts.length > 0) {
              <div class="space-y-2 max-h-48 overflow-y-auto pr-1">
                @for (acc of savedAccounts; track acc.username) {
                  <button (click)="loginAccount(acc)" class="w-full flex items-center justify-between p-3 bg-slate-950/50 hover:bg-cyan-950/40 border border-cyan-500/20 hover:border-cyan-400/50 rounded-2xl transition group text-left">
                    <div class="flex items-center gap-3">
                      <div class="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center font-bold text-white shadow">
                        {{ acc.name.charAt(0).toUpperCase() }}
                      </div>
                      <div>
                        <div class="font-semibold text-slate-100 group-hover:text-cyan-300 transition">{{ acc.name }}</div>
                        <div class="text-xs text-slate-400">@{{ acc.username }}</div>
                      </div>
                    </div>
                    <span class="material-icons text-cyan-400 opacity-0 group-hover:opacity-100 transition">arrow_forward_ios</span>
                  </button>
                }
              </div>
            }

            <div class="space-y-3 pt-2">
              <div>
                <label class="block text-xs uppercase tracking-wider text-slate-400 mb-1">Quick Username</label>
                <div class="flex gap-2">
                  <input type="text" [(ngModel)]="inputUsername" placeholder="Enter username..." (keyup.enter)="handleQuickLogin()"
                    class="flex-1 bg-slate-950/60 border border-cyan-500/30 rounded-xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-cyan-400 transition" />
                  <button (click)="handleQuickLogin()" class="px-5 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-semibold rounded-xl shadow-lg shadow-cyan-500/20 transition">
                    Login
                  </button>
                </div>
              </div>

              @if (errorMsg()) {
                <p class="text-rose-400 text-xs text-center">{{ errorMsg() }}</p>
              }

              <div class="relative flex py-2 items-center">
                <div class="flex-grow border-t border-slate-800"></div>
                <span class="flex-shrink mx-4 text-xs text-slate-500 uppercase tracking-widest">or</span>
                <div class="flex-grow border-t border-slate-800"></div>
              </div>

              <button (click)="isCreating.set(true); errorMsg.set('')" class="w-full bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-cyan-300 font-medium py-3 rounded-xl transition flex items-center justify-center gap-2">
                <span class="material-icons text-sm">person_add</span> Create New Account
              </button>

              <button (click)="loginAsGuest()" class="w-full bg-transparent hover:bg-slate-800/40 text-slate-400 hover:text-slate-200 text-xs py-2 rounded-xl transition">
                Continue as Guest
              </button>
            </div>
          </div>
        }

        <div class="mt-8 text-center text-xs text-slate-500">
          Mahigo Dynami OS v4.2 • Secure Web Sandbox
        </div>
      </div>
    </div>
  `
})
export class AuthComponent {
  osService = inject(OsService);

  isCreating = signal<boolean>(false);
  regUsername = '';
  regName = '';
  regTheme = 'azurite';
  inputUsername = '';
  errorMsg = signal<string>('');

  savedAccounts: UserAccount[] = [];

  constructor() {
    const stored = localStorage.getItem('mahigo_all_accounts');
    if (stored) {
      try {
        this.savedAccounts = JSON.parse(stored);
      } catch (e) {}
    }
    if (this.savedAccounts.length === 0) {
      // Default demo account
      this.savedAccounts = [
        { username: 'admin', name: 'Mahigo Administrator', avatar: 'M', theme: 'azurite', createdAt: new Date().toISOString() }
      ];
      localStorage.setItem('mahigo_all_accounts', JSON.stringify(this.savedAccounts));
    }
  }

  loginAccount(acc: UserAccount) {
    this.osService.login(acc);
  }

  handleQuickLogin() {
    const uname = this.inputUsername.trim().toLowerCase();
    if (!uname) {
      this.errorMsg.set('Please enter a username');
      return;
    }
    const found = this.savedAccounts.find(a => a.username.toLowerCase() === uname);
    if (found) {
      this.osService.login(found);
    } else {
      // Auto create if not found
      const newAcc: UserAccount = {
        username: uname,
        name: uname.charAt(0).toUpperCase() + uname.slice(1),
        avatar: uname.charAt(0).toUpperCase(),
        theme: 'azurite',
        createdAt: new Date().toISOString()
      };
      this.savedAccounts.push(newAcc);
      localStorage.setItem('mahigo_all_accounts', JSON.stringify(this.savedAccounts));
      this.osService.login(newAcc);
    }
  }

  handleRegister() {
    const uname = this.regUsername.trim().toLowerCase();
    const name = this.regName.trim();
    if (!uname || !name) {
      this.errorMsg.set('All fields are required');
      return;
    }
    if (this.savedAccounts.some(a => a.username.toLowerCase() === uname)) {
      this.errorMsg.set('Username already exists');
      return;
    }
    const newAcc: UserAccount = {
      username: uname,
      name,
      avatar: name.charAt(0).toUpperCase(),
      theme: this.regTheme,
      createdAt: new Date().toISOString()
    };
    this.savedAccounts.push(newAcc);
    localStorage.setItem('mahigo_all_accounts', JSON.stringify(this.savedAccounts));
    this.osService.login(newAcc);
  }

  loginAsGuest() {
    const guestAcc: UserAccount = {
      username: 'guest',
      name: 'Guest User',
      avatar: 'G',
      theme: 'azurite',
      createdAt: new Date().toISOString()
    };
    this.osService.login(guestAcc);
  }
}
