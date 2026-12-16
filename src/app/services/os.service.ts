import { Injectable, signal, computed } from '@angular/core';

export interface UserAccount {
  username: string;
  name: string;
  avatar: string;
  theme: string;
  createdAt: string;
}

export interface WindowItem {
  id: string;
  title: string;
  icon: string;
  component: string;
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  zIndex: number;
  position: { x: number; y: number; width: number; height: number };
  data?: any;
}

export interface VFile {
  name: string;
  path: string;
  type: 'file' | 'folder';
  content?: string;
  size?: number;
  updatedAt: string;
}

export interface ThemeConfig {
  id: string;
  name: string;
  primary: string;
  accent: string;
  bgGradient: string;
  cardBg: string;
  textColor: string;
  glass: string;
}

@Injectable({
  providedIn: 'root'
})
export class OsService {
  // Themes
  themes: ThemeConfig[] = [
    {
      id: 'azurite',
      name: 'Azurite',
      primary: 'from-blue-600 to-cyan-500',
      accent: 'text-cyan-400',
      bgGradient: 'from-slate-950 via-blue-950 to-slate-900',
      cardBg: 'bg-blue-950/40 border-cyan-500/20',
      textColor: 'text-cyan-100',
      glass: 'bg-slate-900/80 backdrop-blur-xl border border-cyan-500/30'
    },
    {
      id: 'obsidian',
      name: 'Obsidian',
      primary: 'from-zinc-700 to-zinc-900',
      accent: 'text-zinc-300',
      bgGradient: 'from-zinc-950 via-black to-zinc-900',
      cardBg: 'bg-zinc-900/60 border-zinc-700/30',
      textColor: 'text-zinc-100',
      glass: 'bg-zinc-900/85 backdrop-blur-xl border border-zinc-700/40'
    },
    {
      id: 'sapphire',
      name: 'Sapphire',
      primary: 'from-indigo-600 to-blue-700',
      accent: 'text-indigo-300',
      bgGradient: 'from-slate-950 via-indigo-950 to-blue-950',
      cardBg: 'bg-indigo-950/50 border-indigo-500/30',
      textColor: 'text-indigo-100',
      glass: 'bg-indigo-950/80 backdrop-blur-xl border border-indigo-500/40'
    },
    {
      id: 'ruby',
      name: 'Ruby',
      primary: 'from-rose-600 to-red-600',
      accent: 'text-rose-400',
      bgGradient: 'from-slate-950 via-rose-950 to-zinc-950',
      cardBg: 'bg-rose-950/40 border-rose-500/30',
      textColor: 'text-rose-100',
      glass: 'bg-slate-900/80 backdrop-blur-xl border border-rose-500/30'
    },
    {
      id: 'emerald',
      name: 'Emerald',
      primary: 'from-emerald-600 to-teal-600',
      accent: 'text-emerald-400',
      bgGradient: 'from-slate-950 via-emerald-950 to-zinc-950',
      cardBg: 'bg-emerald-950/40 border-emerald-500/30',
      textColor: 'text-emerald-100',
      glass: 'bg-slate-900/80 backdrop-blur-xl border border-emerald-500/30'
    },
    {
      id: 'amethyst',
      name: 'Amethyst',
      primary: 'from-purple-600 to-violet-600',
      accent: 'text-purple-300',
      bgGradient: 'from-slate-950 via-purple-950 to-zinc-950',
      cardBg: 'bg-purple-950/40 border-purple-500/30',
      textColor: 'text-purple-100',
      glass: 'bg-slate-900/80 backdrop-blur-xl border border-purple-500/30'
    },
    {
      id: 'aquamarine',
      name: 'Aquamarine',
      primary: 'from-teal-500 to-cyan-400',
      accent: 'text-teal-300',
      bgGradient: 'from-slate-950 via-teal-950 to-cyan-950',
      cardBg: 'bg-teal-950/40 border-teal-500/30',
      textColor: 'text-teal-100',
      glass: 'bg-slate-900/80 backdrop-blur-xl border border-teal-500/30'
    },
    {
      id: 'pearl',
      name: 'Pearl',
      primary: 'from-slate-200 to-slate-400 text-slate-900',
      accent: 'text-slate-700',
      bgGradient: 'from-slate-100 via-slate-200 to-zinc-100',
      cardBg: 'bg-white/80 border-slate-300 shadow-lg text-slate-900',
      textColor: 'text-slate-900',
      glass: 'bg-white/90 backdrop-blur-xl border border-slate-200 text-slate-900'
    },
    {
      id: 'quartz',
      name: 'Quartz',
      primary: 'from-pink-400 to-purple-400',
      accent: 'text-pink-300',
      bgGradient: 'from-zinc-900 via-purple-950 to-slate-950',
      cardBg: 'bg-purple-900/30 border-pink-500/30',
      textColor: 'text-pink-100',
      glass: 'bg-zinc-900/80 backdrop-blur-xl border border-pink-500/30'
    }
  ];

  // User State
  currentUser = signal<UserAccount | null>(null);
  currentTheme = signal<ThemeConfig>(this.themes[0]);
  wallpaper = signal<string>('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&q=80&w=2000');
  customCursor = signal<boolean>(true);

  // Windows State
  windows = signal<WindowItem[]>([]);
  activeWindowId = signal<string | null>(null);
  highestZIndex = signal<number>(100);

  // Start Menu & Notifications State
  startMenuOpen = signal<boolean>(false);
  notifications = signal<{ id: string; title: string; message: string; time: string }[]>([]);

  // File System State
  files = signal<VFile[]>([
    { name: 'Welcome.txt', path: '/home/user/Documents/Welcome.txt', type: 'file', content: 'Welcome to Mahigo Dynami OS!\nAn infinite dynamic web operating system with WASM terminal, Playwright browser automation, and rich apps.\nEnjoy exploring!', size: 180, updatedAt: new Date().toISOString() },
    { name: 'script.js', path: '/home/user/Documents/script.js', type: 'file', content: '// Mahigo automation script\nconsole.log("Hello from Mahigo JS Engine!");\nfunction run() {\n  return "Automation Success";\n}\nrun();', size: 120, updatedAt: new Date().toISOString() },
    { name: 'notes.md', path: '/home/user/Documents/notes.md', type: 'file', content: '# Project Notes\n- Build infinite dynamic OS\n- Test Playwright browser downloads\n- Run WASM zsh commands', size: 95, updatedAt: new Date().toISOString() }
  ]);

  constructor() {
    // Load persisted user if any
    const saved = localStorage.getItem('mahigo_current_user');
    if (saved) {
      try {
        const u = JSON.parse(saved);
        this.currentUser.set(u);
        const th = this.themes.find(t => t.id === u.theme);
        if (th) this.currentTheme.set(th);
      } catch (e) {}
    }

    // Load persisted files
    const savedFiles = localStorage.getItem('mahigo_files');
    if (savedFiles) {
      try {
        this.files.set(JSON.parse(savedFiles));
      } catch (e) {}
    }
  }

  login(account: UserAccount) {
    this.currentUser.set(account);
    localStorage.setItem('mahigo_current_user', JSON.stringify(account));
    const th = this.themes.find(t => t.id === account.theme);
    if (th) this.currentTheme.set(th);
    this.addNotification('System', `Welcome back, ${account.name}!`);
  }

  logout() {
    this.currentUser.set(null);
    localStorage.removeItem('mahigo_current_user');
  }

  setTheme(themeId: string) {
    const th = this.themes.find(t => t.id === themeId);
    if (th) {
      this.currentTheme.set(th);
      if (this.currentUser()) {
        const u = this.currentUser()!;
        u.theme = themeId;
        this.currentUser.set({ ...u });
        localStorage.setItem('mahigo_current_user', JSON.stringify(u));
      }
    }
  }

  setWallpaper(url: string) {
    this.wallpaper.set(url);
  }

  // Window Management
  openWindow(component: string, title: string, icon: string, data?: any) {
    const existing = this.windows().find(w => w.component === component && !w.isOpen);
    const zIndex = this.highestZIndex() + 1;
    this.highestZIndex.set(zIndex);

    if (existing) {
      this.windows.update(list => list.map(w => w.id === existing.id ? { ...w, isOpen: true, isMinimized: false, zIndex, data: data || w.data } : w));
      this.activeWindowId.set(existing.id);
      return;
    }

    // check if already open
    const openAlready = this.windows().find(w => w.component === component);
    if (openAlready) {
      this.focusWindow(openAlready.id);
      return;
    }

    const id = 'win_' + Math.random().toString(36.substring(2, 9));
    // Calculate cascade position
    const offset = (this.windows().length * 30) % 200;
    const newWindow: WindowItem = {
      id,
      title,
      icon,
      component,
      isOpen: true,
      isMinimized: false,
      isMaximized: false,
      zIndex,
      position: {
        x: 100 + offset,
        y: 80 + offset,
        width: 800,
        height: 550
      },
      data
    };

    this.windows.update(list => [...list, newWindow]);
    this.activeWindowId.set(id);
    this.startMenuOpen.set(false);
  }

  closeWindow(id: string) {
    this.windows.update(list => list.filter(w => w.id !== id));
    if (this.activeWindowId() === id) {
      const remaining = this.windows();
      if (remaining.length > 0) {
        this.activeWindowId.set(remaining[remaining.length - 1].id);
      } else {
        this.activeWindowId.set(null);
      }
    }
  }

  minimizeWindow(id: string) {
    this.windows.update(list => list.map(w => w.id === id ? { ...w, isMinimized: true } : w));
    if (this.activeWindowId() === id) {
      this.activeWindowId.set(null);
    }
  }

  maximizeWindow(id: string) {
    this.windows.update(list => list.map(w => w.id === id ? { ...w, isMaximized: !w.isMaximized } : w));
    this.focusWindow(id);
  }

  focusWindow(id: string) {
    const zIndex = this.highestZIndex() + 1;
    this.highestZIndex.set(zIndex);
    this.windows.update(list => list.map(w => w.id === id ? { ...w, isMinimized: false, zIndex } : w));
    this.activeWindowId.set(id);
  }

  // Notifications
  addNotification(title: string, message: string) {
    const id = Math.random().toString();
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    this.notifications.update(n => [{ id, title, message, time }, ...n.slice(0, 9)]);
    // Play subtle audio beep
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch (e) {}
  }

  // File System Operations
  saveFile(path: string, content: string) {
    this.files.update(list => {
      const idx = list.findIndex(f => f.path === path);
      if (idx >= 0) {
        const updated = [...list];
        updated[idx] = { ...updated[idx], content, size: content.length, updatedAt: new Date().toISOString() };
        localStorage.setItem('mahigo_files', JSON.stringify(updated));
        return updated;
      } else {
        const name = path.split('/').pop() || 'new_file.txt';
        const newFile: VFile = { name, path, type: 'file', content, size: content.length, updatedAt: new Date().toISOString() };
        const updated = [...list, newFile];
        localStorage.setItem('mahigo_files', JSON.stringify(updated));
        return updated;
      }
    });
    this.addNotification('File Saved', path);
  }

  createFile(file: VFile) {
    this.files.update(list => {
      const updated = [...list, file];
      localStorage.setItem('mahigo_files', JSON.stringify(updated));
      return updated;
    });
  }

  deleteFile(path: string) {
    this.files.update(list => {
      const updated = list.filter(f => f.path !== path);
      localStorage.setItem('mahigo_files', JSON.stringify(updated));
      return updated;
    });
  }
}
