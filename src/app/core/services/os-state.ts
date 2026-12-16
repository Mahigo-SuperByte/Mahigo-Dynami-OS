import {DestroyRef, Injectable, PLATFORM_ID, computed, effect, inject, signal} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ColorMode,
  CursorStyle,
  DynamicScriptRecord,
  GemstoneThemeId,
  OsFileRecord,
  OsFolder,
  OsWindowState,
  ScriptKind,
  UserProfileRecord,
} from '../models/os-types';
import {applyThemeCssVariables, getThemeConfig} from '../data/themes';
import {getAppDefinition, OS_APPS_CATALOG} from '../data/apps-catalog';
import {AtmosAudio} from './atmos-audio';
import {OperationType, getFirebaseClients, handleFirestoreError} from './firebase-client';

export interface OsToast {
  id: string;
  title: string;
  detail: string;
  kind: 'info' | 'success' | 'error';
}

const LOCAL_STATE_KEY = 'mahigo_dynami_os_state_v1';
const LOCAL_FILES_KEY = 'mahigo_dynami_os_files_v1';
const LOCAL_SCRIPTS_KEY = 'mahigo_dynami_os_scripts_v1';
const LOCAL_ACCOUNTS_KEY = 'mahigo_dynami_os_accounts_v1';
const LOCAL_ACTIVE_SESSION_KEY = 'mahigo_dynami_os_active_user_v1';

interface LocalStoredAccount {
  uid: string;
  displayName: string;
  handle: string;
  email: string;
  avatarGem: GemstoneThemeId;
  saltHex: string;
  passwordHashHex: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPasswordWithSalt(password: string, saltHex: string): Promise<string> {
  const data = new TextEncoder().encode(`${saltHex}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

const STARTER_FILES: OsFileRecord[] = [
  {
    id: 'file_welcome_md',
    name: 'welcome_mahigo.md',
    folder: 'Documents',
    mimeType: 'text/markdown',
    size: 428,
    sourceApp: 'System',
    contentText: `# Mahigo Dynami OS\n\nWelcome to Mahigo Dynami OS (Azurite Edition).\n\n- Launch 29+ web apps powered by Microsoft Playwright Chromium.\n- Download pages, PDFs, screenshots, and files directly into File Manager.\n- Import files from your computer and upload them into any Playwright page.\n- Run Oh My Zsh commands and local scripts inside the Terminal.\n- Compose infinite dynamic JS functions in Dynami JS Forge.\n- Enjoy Dolby Atmos 7.1.4 spatial audio across every window.`,
    isExecutable: false,
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'file_hello_zsh',
    name: 'mahigo_diag.zsh',
    folder: 'Scripts',
    mimeType: 'text/x-shellscript',
    size: 215,
    sourceApp: 'Zsh Terminal',
    contentText: `#!/bin/zsh\necho "Mahigo Dynami OS :: Oh My Zsh Diagnostics"\necho "Active Theme: $THEME ($COLOR_MODE)"\necho "User: $USER@mahigo-dynami"\nwasm-bench 32\natmos chime`,
    isExecutable: true,
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'file_auto_js',
    name: 'theme_pulse.js',
    folder: 'Scripts',
    mimeType: 'application/javascript',
    size: 290,
    sourceApp: 'Dynami JS Forge',
    contentText: `// Dynamic OS Script: Cycle gemstone pulse & play Atmos harmonic\nconst gems = ['azurite', 'sapphire', 'emerald', 'ruby', 'amethyst'];\nconst pick = gems[Math.floor(Math.random() * gems.length)];\nMahigoOS.theme.set(pick);\nMahigoOS.atmos.play('download');\nreturn \`Switched dynamically to \${pick}!\`;`,
    isExecutable: true,
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
  },
];

const STARTER_SCRIPTS: DynamicScriptRecord[] = [
  {
    id: 'scr_theme_cycle',
    name: 'Gemstone Theme Switcher',
    kind: 'js-function',
    description: 'Dynamically switches gemstone theme, toggles dark/light mode, and plays Atmos feedback.',
    code: `// Infinite JS Function: Dynamic Gemstone Switch\nMahigoOS.theme.set('emerald');\nMahigoOS.atmos.play('open');\nMahigoOS.notify('Theme Applied', 'Emerald mineral palette is now active.');\nreturn { theme: MahigoOS.theme.current(), mode: MahigoOS.theme.mode() };`,
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'scr_pw_extract',
    name: 'Playwright Page Harvester',
    kind: 'playwright-auto',
    description: 'Extracts page title & links from active Playwright Chromium tab and saves JSON to File Manager.',
    code: `const title = await pw.title();\nconst links = await pw.extractLinks();\nawait pw.saveToFileManager('harvested_links.json', JSON.stringify({ title, count: links.length, links }, null, 2), 'application/json');\npw.log('Saved', links.length, 'links from', title);\nreturn links.length;`,
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
  },
  {
    id: 'scr_zsh_sys',
    name: 'System & WASM Health Check',
    kind: 'zsh-script',
    description: 'Runs local Zsh script with WebAssembly benchmark and file audit.',
    code: `uname -a\nls Scripts\nwasm-bench 34\necho "All systems nominal."`,
    createdAt: '2026-12-16T00:00:00.000Z',
    updatedAt: '2026-12-16T00:00:00.000Z',
  },
];

@Injectable({providedIn: 'root'})
export class OsState {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);
  private readonly destroyRef = inject(DestroyRef);
  private readonly atmos = inject(AtmosAudio);

  // Auth & Boot State
  readonly authReady = signal(false);
  readonly authBusy = signal(false);
  readonly authError = signal<string | null>(null);
  readonly firebaseUser = signal<User | null>(null);
  readonly userProfile = signal<UserProfileRecord | null>(null);
  readonly needsOnboarding = signal(false);
  readonly sessionStarted = signal(false);
  private creatingEmailAccount = false;

  // Appearance & Preferences
  readonly themeId = signal<GemstoneThemeId>('azurite');
  readonly colorMode = signal<ColorMode>('dark');
  readonly cursorEnabled = signal<boolean>(true);
  readonly cursorStyle = signal<CursorStyle>('crystal');
  readonly terminalTheme = signal<string>('azurite-crystal');

  // Desktop & Window Manager
  readonly windows = signal<OsWindowState[]>([]);
  readonly activeWindowId = signal<string | null>(null);
  readonly launcherOpen = signal<boolean>(false);
  readonly toasts = signal<OsToast[]>([]);

  // File Manager & Dynamic Scripts
  readonly files = signal<OsFileRecord[]>(STARTER_FILES);
  readonly scripts = signal<DynamicScriptRecord[]>(STARTER_SCRIPTS);

  // Live Browser Active Session Link (for JS Forge & Terminal bridges)
  readonly activeBrowserSessionId = signal<string | null>(null);

  readonly activeTheme = computed(() => getThemeConfig(this.themeId()));
  readonly visibleWindows = computed(() => this.windows().filter((w) => !w.minimized));

  private nextZ = 20;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubAuth: (() => void) | null = null;

  constructor() {
    if (this.isBrowser) {
      this.hydrateLocalState();
      this.setupThemeEffect();
      this.setupLocalPersistenceEffect();
      this.exposeGlobalDynamiApi();
      this.initAuthListener();
      this.checkAutostartQuery();
    } else {
      this.authReady.set(true);
    }

    this.destroyRef.onDestroy(() => {
      this.unsubAuth?.();
      if (this.persistTimer) clearTimeout(this.persistTimer);
    });
  }

  private checkAutostartQuery(): void {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      this.userProfile.set({
        uid: 'preview-mahigo-user',
        displayName: 'Mahigo Explorer',
        handle: 'mahigo_dev',
        email: 'preview@mahigo.os',
        avatarGem: 'azurite',
        isGuestPreview: true,
      });
      this.needsOnboarding.set(false);
      this.sessionStarted.set(true);
      this.authReady.set(true);
      if (this.windows().length === 0) {
        this.openDefaultWorkspaceWindows();
      }
    }
  }

  private setupThemeEffect(): void {
    effect(() => {
      const t = this.themeId();
      const m = this.colorMode();
      applyThemeCssVariables(document.documentElement, t, m);
    });
  }

  private setupLocalPersistenceEffect(): void {
    effect(() => {
      if (!this.isBrowser) return;
      const snapshot = {
        themeId: this.themeId(),
        colorMode: this.colorMode(),
        cursorEnabled: this.cursorEnabled(),
        cursorStyle: this.cursorStyle(),
        terminalTheme: this.terminalTheme(),
        atmosPreset: this.atmos.preset(),
        atmosEnabled: this.atmos.enabled(),
        windows: this.windows(),
      };
      try {
        localStorage.setItem(LOCAL_STATE_KEY, JSON.stringify(snapshot));
      } catch {
        // ignore storage quota errors
      }
      this.scheduleCloudStateSync();
    });

    effect(() => {
      if (!this.isBrowser) return;
      try {
        localStorage.setItem(LOCAL_FILES_KEY, JSON.stringify(this.files().slice(0, 60)));
        localStorage.setItem(LOCAL_SCRIPTS_KEY, JSON.stringify(this.scripts().slice(0, 40)));
      } catch {
        // ignore
      }
    });
  }

  private hydrateLocalState(): void {
    try {
      const raw = localStorage.getItem(LOCAL_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.themeId) this.themeId.set(parsed.themeId);
        if (parsed.colorMode === 'dark' || parsed.colorMode === 'light') this.colorMode.set(parsed.colorMode);
        if (typeof parsed.cursorEnabled === 'boolean') this.cursorEnabled.set(parsed.cursorEnabled);
        if (parsed.cursorStyle) this.cursorStyle.set(parsed.cursorStyle);
        if (parsed.terminalTheme) this.terminalTheme.set(parsed.terminalTheme);
        if (parsed.atmosPreset) this.atmos.setPreset(parsed.atmosPreset);
        if (typeof parsed.atmosEnabled === 'boolean') this.atmos.enabled.set(parsed.atmosEnabled);
        if (Array.isArray(parsed.windows) && parsed.windows.length > 0) {
          this.windows.set(parsed.windows);
          const maxZ = Math.max(20, ...parsed.windows.map((w: OsWindowState) => w.zIndex || 20));
          this.nextZ = maxZ + 1;
          this.activeWindowId.set(parsed.windows[parsed.windows.length - 1]?.windowId ?? null);
        }
      }
      const rawFiles = localStorage.getItem(LOCAL_FILES_KEY);
      if (rawFiles) {
        const parsedFiles = JSON.parse(rawFiles);
        if (Array.isArray(parsedFiles) && parsedFiles.length > 0) {
          this.files.set(parsedFiles);
        }
      }
      const rawScripts = localStorage.getItem(LOCAL_SCRIPTS_KEY);
      if (rawScripts) {
        const parsedScripts = JSON.parse(rawScripts);
        if (Array.isArray(parsedScripts) && parsedScripts.length > 0) {
          this.scripts.set(parsedScripts);
        }
      }
    } catch {
      // ignore corrupted local cache
    }
  }

  private initAuthListener(): void {
    const activeLocal = this.readActiveLocalProfile();
    if (activeLocal) {
      this.userProfile.set(activeLocal);
      this.themeId.set(activeLocal.avatarGem);
      this.sessionStarted.set(true);
      this.needsOnboarding.set(false);
      this.authReady.set(true);
      if (this.windows().length === 0) {
        this.openDefaultWorkspaceWindows();
      }
    }

    const {auth} = getFirebaseClients();
    this.unsubAuth = onAuthStateChanged(auth, async (user) => {
      this.firebaseUser.set(user);
      if (!user) {
        if (!this.userProfile()?.isGuestPreview && !this.readActiveLocalProfile()) {
          this.userProfile.set(null);
          this.needsOnboarding.set(false);
          this.sessionStarted.set(false);
        }
        this.authReady.set(true);
        return;
      }

      if (this.creatingEmailAccount) {
        this.authReady.set(true);
        return;
      }

      try {
        await this.loadUserWorkspaceFromFirestore(user);
      } catch (err) {
        this.authError.set(err instanceof Error ? err.message : 'Unable to load workspace profile.');
      } finally {
        this.authReady.set(true);
      }
    });
  }

  private readLocalAccounts(): LocalStoredAccount[] {
    try {
      const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
      return raw ? (JSON.parse(raw) as LocalStoredAccount[]) : [];
    } catch {
      return [];
    }
  }

  private saveLocalAccounts(accounts: LocalStoredAccount[]): void {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accounts.slice(0, 20)));
  }

  private readActiveLocalProfile(): UserProfileRecord | null {
    try {
      const raw = localStorage.getItem(LOCAL_ACTIVE_SESSION_KEY);
      return raw ? (JSON.parse(raw) as UserProfileRecord) : null;
    } catch {
      return null;
    }
  }

  async signInWithEmail(email: string, password: string): Promise<void> {
    if (!this.isBrowser) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      this.authError.set('Please enter your email and password.');
      return;
    }

    this.authBusy.set(true);
    this.authError.set(null);
    try {
      const {auth} = getFirebaseClients();
      await signInWithEmailAndPassword(auth, cleanEmail, password);
      this.atmos.playSpatialTone('open');
    } catch (err) {
      const code = (err as {code?: string})?.code || '';
      const accounts = this.readLocalAccounts();
      const matched = accounts.find((a) => a.email === cleanEmail);

      if (matched) {
        const candidateHash = await hashPasswordWithSalt(password, matched.saltHex);
        if (candidateHash === matched.passwordHashHex) {
          const profile: UserProfileRecord = {
            uid: matched.uid,
            displayName: matched.displayName,
            handle: matched.handle,
            email: matched.email,
            avatarGem: matched.avatarGem,
            isGuestPreview: true,
          };
          localStorage.setItem(LOCAL_ACTIVE_SESSION_KEY, JSON.stringify(profile));
          this.userProfile.set(profile);
          this.themeId.set(profile.avatarGem);
          this.needsOnboarding.set(false);
          this.sessionStarted.set(true);
          if (this.windows().length === 0) {
            this.openDefaultWorkspaceWindows();
          }
          this.atmos.playSpatialTone('open');
          this.notify('Signed In', `Welcome back, ${profile.displayName}.`, 'success');
          return;
        }
        this.authError.set('Incorrect password for this account.');
        this.atmos.playSpatialTone('error');
        return;
      }

      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        this.authError.set('No local account found for that email yet. Switch to Create Account to get started.');
      } else {
        this.authError.set(err instanceof Error ? err.message : 'Sign-in failed.');
      }
      this.atmos.playSpatialTone('error');
    } finally {
      this.authBusy.set(false);
    }
  }

  async createAccountWithEmail(params: {
    displayName: string;
    handle: string;
    email: string;
    password: string;
    avatarGem: GemstoneThemeId;
  }): Promise<void> {
    if (!this.isBrowser) return;
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.displayName.trim().slice(0, 80) || 'Mahigo Explorer';
    const cleanHandle =
      params.handle
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '_')
        .slice(0, 40) || 'mahigo_user';

    if (!cleanEmail || params.password.length < 6) {
      this.authError.set('Enter a valid email and a password of at least 6 characters.');
      return;
    }

    this.authBusy.set(true);
    this.authError.set(null);
    this.creatingEmailAccount = true;
    try {
      const {auth} = getFirebaseClients();
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
      await updateProfile(cred.user, {displayName: cleanName}).catch(() => undefined);
      this.firebaseUser.set(cred.user);
      if (cred.user.emailVerified) {
        await this.completeAccountOnboarding({
          displayName: cleanName,
          handle: cleanHandle,
          avatarGem: params.avatarGem,
        });
      } else {
        const profile: UserProfileRecord = {
          uid: cred.user.uid,
          displayName: cleanName,
          handle: cleanHandle,
          email: cleanEmail,
          avatarGem: params.avatarGem,
          isGuestPreview: true,
        };
        this.userProfile.set(profile);
        this.themeId.set(params.avatarGem);
        this.needsOnboarding.set(false);
        this.sessionStarted.set(true);
        if (this.windows().length === 0) {
          this.openDefaultWorkspaceWindows();
        }
        this.atmos.playSpatialTone('open');
        this.notify('Account Created', `Welcome to Mahigo Dynami OS, ${cleanName}.`, 'success');
      }
    } catch (err) {
      const code = (err as {code?: string})?.code || '';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/configuration-not-found' ||
        code === 'auth/network-request-failed'
      ) {
        const existing = this.readLocalAccounts();
        if (existing.some((a) => a.email === cleanEmail)) {
          this.authError.set('An account with this email already exists. Switch to Sign In.');
          this.atmos.playSpatialTone('error');
          return;
        }
        const saltBytes = crypto.getRandomValues(new Uint8Array(16));
        const saltHex = bytesToHex(saltBytes);
        const passwordHashHex = await hashPasswordWithSalt(params.password, saltHex);
        const uid = `local_${bytesToHex(crypto.getRandomValues(new Uint8Array(8)))}`;
        const stored: LocalStoredAccount = {
          uid,
          displayName: cleanName,
          handle: cleanHandle,
          email: cleanEmail,
          avatarGem: params.avatarGem,
          saltHex,
          passwordHashHex,
        };
        this.saveLocalAccounts([...existing, stored]);
        const profile: UserProfileRecord = {
          uid,
          displayName: cleanName,
          handle: cleanHandle,
          email: cleanEmail,
          avatarGem: params.avatarGem,
          isGuestPreview: true,
        };
        localStorage.setItem(LOCAL_ACTIVE_SESSION_KEY, JSON.stringify(profile));
        this.userProfile.set(profile);
        this.themeId.set(params.avatarGem);
        this.needsOnboarding.set(false);
        this.sessionStarted.set(true);
        if (this.windows().length === 0) {
          this.openDefaultWorkspaceWindows();
        }
        this.atmos.playSpatialTone('open');
        this.notify('Account Created', `Welcome to Mahigo Dynami OS, ${cleanName}.`, 'success');
      } else {
        this.authError.set(err instanceof Error ? err.message : 'Account creation failed.');
        this.atmos.playSpatialTone('error');
      }
    } finally {
      this.creatingEmailAccount = false;
      this.authBusy.set(false);
    }
  }

  async completeAccountOnboarding(params: {
    displayName: string;
    handle: string;
    avatarGem: GemstoneThemeId;
  }): Promise<void> {
    const user = this.firebaseUser();
    if (!user) return;
    const cleanName = params.displayName.trim().slice(0, 80) || user.displayName || 'Mahigo User';
    const cleanHandle =
      params.handle
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '_')
        .slice(0, 40) || 'mahigo_user';

    this.authBusy.set(true);
    this.authError.set(null);
    try {
      const {db} = getFirebaseClients();
      const batch = writeBatch(db);
      const userRef = doc(db, 'users', user.uid);
      const stateRef = doc(db, 'users', user.uid, 'osState', 'workspace');

      batch.set(userRef, {
        uid: user.uid,
        displayName: cleanName,
        handle: cleanHandle.length >= 2 ? cleanHandle : `${cleanHandle}_os`,
        email: (user.email || '').slice(0, 254),
        avatarGem: params.avatarGem,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      this.themeId.set(params.avatarGem);
      batch.set(stateRef, {
        ownerId: user.uid,
        theme: params.avatarGem,
        colorMode: this.colorMode(),
        cursorStyle: this.cursorStyle(),
        cursorEnabled: this.cursorEnabled(),
        terminalTheme: this.terminalTheme(),
        atmosPreset: this.atmos.preset(),
        atmosEnabled: this.atmos.enabled(),
        windowCount: this.windows().length,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      this.userProfile.set({
        uid: user.uid,
        displayName: cleanName,
        handle: cleanHandle,
        email: user.email || '',
        avatarGem: params.avatarGem,
      });
      this.needsOnboarding.set(false);
      this.sessionStarted.set(true);
      if (this.windows().length === 0) {
        this.openDefaultWorkspaceWindows();
      }
      this.notify('Account Created', `Welcome to Mahigo Dynami OS, ${cleanName}.`, 'success');
    } catch (err) {
      this.authError.set(err instanceof Error ? err.message : 'Account setup failed.');
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    } finally {
      this.authBusy.set(false);
    }
  }

  private async loadUserWorkspaceFromFirestore(user: User): Promise<void> {
    const {db} = getFirebaseClients();
    const userPath = `users/${user.uid}`;
    let userSnap;
    try {
      userSnap = await getDoc(doc(db, 'users', user.uid));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, userPath);
    }

    if (!userSnap.exists()) {
      this.needsOnboarding.set(true);
      this.sessionStarted.set(false);
      return;
    }

    const data = userSnap.data();
    this.userProfile.set({
      uid: user.uid,
      displayName: String(data['displayName'] || user.displayName || 'User'),
      handle: String(data['handle'] || 'mahigo_user'),
      email: String(data['email'] || user.email || ''),
      avatarGem: (data['avatarGem'] as GemstoneThemeId) || 'azurite',
    });
    this.needsOnboarding.set(false);
    this.sessionStarted.set(true);

    // Load OS State
    try {
      const stateSnap = await getDoc(doc(db, 'users', user.uid, 'osState', 'workspace'));
      if (stateSnap.exists()) {
        const st = stateSnap.data();
        if (st['theme']) this.themeId.set(st['theme'] as GemstoneThemeId);
        if (st['colorMode'] === 'dark' || st['colorMode'] === 'light') this.colorMode.set(st['colorMode']);
        if (typeof st['cursorEnabled'] === 'boolean') this.cursorEnabled.set(st['cursorEnabled']);
        if (st['cursorStyle']) this.cursorStyle.set(st['cursorStyle'] as CursorStyle);
        if (st['terminalTheme']) this.terminalTheme.set(String(st['terminalTheme']));
        if (st['atmosPreset']) this.atmos.setPreset(st['atmosPreset']);
        if (typeof st['atmosEnabled'] === 'boolean') this.atmos.enabled.set(st['atmosEnabled']);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${user.uid}/osState/workspace`);
    }

    // Load user files (bounded)
    try {
      const filesQ = query(
        collection(db, 'users', user.uid, 'files'),
        where('ownerId', '==', user.uid),
        limit(50),
      );
      const filesSnap = await getDocs(filesQ);
      if (!filesSnap.empty) {
        const cloudFiles: OsFileRecord[] = filesSnap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            name: String(v['name']),
            folder: (v['folder'] as OsFolder) || 'Downloads',
            mimeType: String(v['mimeType'] || 'text/plain'),
            size: Number(v['size'] || 0),
            sourceApp: String(v['sourceApp'] || 'System'),
            contentText: String(v['contentText'] || ''),
            serverFileId: v['serverFileId'] ? String(v['serverFileId']) : undefined,
            isExecutable: Boolean(v['isExecutable']),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        });
        this.files.set(cloudFiles);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/files`);
    }

    // Load user scripts (bounded)
    try {
      const scriptsQ = query(
        collection(db, 'users', user.uid, 'scripts'),
        where('ownerId', '==', user.uid),
        limit(30),
      );
      const scriptsSnap = await getDocs(scriptsQ);
      if (!scriptsSnap.empty) {
        const cloudScripts: DynamicScriptRecord[] = scriptsSnap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            name: String(v['name']),
            kind: (v['kind'] as ScriptKind) || 'js-function',
            description: String(v['description'] || ''),
            code: String(v['code'] || ''),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        });
        this.scripts.set(cloudScripts);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/scripts`);
    }

    if (this.windows().length === 0) {
      this.openDefaultWorkspaceWindows();
    }
  }

  private scheduleCloudStateSync(): void {
    const user = this.firebaseUser();
    if (!user || this.needsOnboarding() || !this.sessionStarted()) return;
    if (this.persistTimer) clearTimeout(this.persistTimer);

    this.persistTimer = setTimeout(async () => {
      try {
        const {db} = getFirebaseClients();
        await setDoc(
          doc(db, 'users', user.uid, 'osState', 'workspace'),
          {
            ownerId: user.uid,
            theme: this.themeId(),
            colorMode: this.colorMode(),
            cursorStyle: this.cursorStyle(),
            cursorEnabled: this.cursorEnabled(),
            terminalTheme: this.terminalTheme(),
            atmosPreset: this.atmos.preset(),
            atmosEnabled: this.atmos.enabled(),
            windowCount: Math.min(25, this.windows().length),
            updatedAt: serverTimestamp(),
          },
          {merge: true},
        );
      } catch (err) {
        console.warn('Workspace sync skipped:', err);
      }
    }, 1500);
  }

  async signOutUser(): Promise<void> {
    if (!this.isBrowser) return;
    localStorage.removeItem(LOCAL_ACTIVE_SESSION_KEY);
    if (this.userProfile()?.isGuestPreview && !this.firebaseUser()) {
      this.userProfile.set(null);
      this.sessionStarted.set(false);
      return;
    }
    const {auth} = getFirebaseClients();
    await signOut(auth).catch(() => undefined);
    this.sessionStarted.set(false);
    this.userProfile.set(null);
  }

  openDefaultWorkspaceWindows(): void {
    this.openApp('browser', {initialUrl: 'https://www.wolframalpha.com'});
  }

  // Theme & Appearance Controls
  setTheme(themeId: GemstoneThemeId): void {
    this.themeId.set(themeId);
    this.atmos.playSpatialTone('click');
  }

  toggleColorMode(): void {
    this.colorMode.update((m) => (m === 'dark' ? 'light' : 'dark'));
    this.atmos.playSpatialTone('click');
  }

  setColorMode(mode: ColorMode): void {
    this.colorMode.set(mode);
  }

  setCursorStyle(style: CursorStyle): void {
    this.cursorStyle.set(style);
    this.atmos.playSpatialTone('click');
  }

  toggleCursor(): void {
    this.cursorEnabled.update((v) => !v);
  }

  // Window Manager Controls
  openApp(appId: string, opts?: {initialUrl?: string; initialFileId?: string}): string {
    const def = getAppDefinition(appId);
    if (!def) return '';

    const existing = !opts?.initialUrl && !opts?.initialFileId
      ? this.windows().find((w) => w.appId === appId)
      : undefined;

    if (existing) {
      this.focusWindow(existing.windowId);
      if (existing.minimized) {
        this.windows.update((list) =>
          list.map((w) => (w.windowId === existing.windowId ? {...w, minimized: false} : w)),
        );
      }
      this.launcherOpen.set(false);
      return existing.windowId;
    }

    const offset = (this.windows().length % 6) * 28;
    const viewportW = this.isBrowser ? window.innerWidth : 1440;
    const viewportH = this.isBrowser ? window.innerHeight : 900;
    const width = Math.min(def.defaultWidth, Math.max(360, viewportW - 48));
    const height = Math.min(def.defaultHeight, Math.max(320, viewportH - 128));
    const baseLeft = viewportW >= 1024 ? 228 : 20;
    const x = Math.max(16, Math.min(viewportW - width - 16, baseLeft + offset));
    const y = Math.max(52, Math.min(viewportH - height - 76, 60 + offset));

    const windowId = `win_${appId}_${Date.now().toString(36)}`;
    const newWin: OsWindowState = {
      windowId,
      appId,
      title: def.name,
      x,
      y,
      width,
      height,
      zIndex: ++this.nextZ,
      minimized: false,
      maximized: false,
      pinned: false,
      initialUrl: opts?.initialUrl ?? def.url,
      initialFileId: opts?.initialFileId,
    };

    this.windows.update((list) => [...list, newWin]);
    this.activeWindowId.set(windowId);
    this.launcherOpen.set(false);

    const rx = (x + width / 2) / Math.max(1, viewportW);
    const ry = (y + height / 2) / Math.max(1, viewportH);
    this.atmos.playSpatialTone('open', rx, ry);
    return windowId;
  }

  focusWindow(windowId: string): void {
    const target = this.windows().find((w) => w.windowId === windowId);
    if (!target) return;
    const newZ = ++this.nextZ;
    this.windows.update((list) =>
      list.map((w) =>
        w.windowId === windowId ? {...w, zIndex: w.pinned ? newZ + 500 : newZ, minimized: false} : w,
      ),
    );
    this.activeWindowId.set(windowId);
  }

  closeWindow(windowId: string): void {
    const target = this.windows().find((w) => w.windowId === windowId);
    this.windows.update((list) => list.filter((w) => w.windowId !== windowId));
    if (this.activeWindowId() === windowId) {
      const remaining = this.windows();
      this.activeWindowId.set(remaining.length ? remaining[remaining.length - 1].windowId : null);
    }
    if (target) {
      this.atmos.playSpatialTone('close');
    }
  }

  minimizeWindow(windowId: string): void {
    this.windows.update((list) =>
      list.map((w) => (w.windowId === windowId ? {...w, minimized: true} : w)),
    );
    this.atmos.playSpatialTone('click');
  }

  toggleMaximizeWindow(windowId: string): void {
    this.windows.update((list) =>
      list.map((w) => (w.windowId === windowId ? {...w, maximized: !w.maximized} : w)),
    );
    this.focusWindow(windowId);
    this.atmos.playSpatialTone('click');
  }

  togglePinWindow(windowId: string): void {
    this.windows.update((list) =>
      list.map((w) => (w.windowId === windowId ? {...w, pinned: !w.pinned} : w)),
    );
    this.focusWindow(windowId);
  }

  updateWindowGeometry(windowId: string, patch: Partial<Pick<OsWindowState, 'x' | 'y' | 'width' | 'height'>>): void {
    this.windows.update((list) =>
      list.map((w) => (w.windowId === windowId ? {...w, ...patch} : w)),
    );
  }

  // File Manager Mutations
  async addFile(entry: {
    name: string;
    folder: OsFolder;
    mimeType: string;
    size: number;
    sourceApp: string;
    contentText: string;
    serverFileId?: string;
    isExecutable?: boolean;
  }): Promise<OsFileRecord> {
    const id = `file_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const record: OsFileRecord = {
      id,
      name: entry.name.slice(0, 180),
      folder: entry.folder,
      mimeType: entry.mimeType.slice(0, 120),
      size: entry.size,
      sourceApp: entry.sourceApp.slice(0, 100),
      contentText: entry.contentText.slice(0, 48000),
      serverFileId: entry.serverFileId,
      isExecutable: entry.isExecutable ?? /\.(js|mjs|sh|zsh|pw\.js)$/i.test(entry.name),
      createdAt: now,
      updatedAt: now,
    };

    this.files.update((list) => [record, ...list]);
    this.atmos.playSpatialTone('download', 0.25, 0.4);
    this.notify('File Saved', `${record.name} -> ${record.folder}`, 'success');

    const user = this.firebaseUser();
    if (user && !this.needsOnboarding()) {
      try {
        const {db} = getFirebaseClients();
        await setDoc(doc(db, 'users', user.uid, 'files', id), {
          ownerId: user.uid,
          name: record.name,
          folder: record.folder,
          mimeType: record.mimeType,
          size: record.size,
          sourceApp: record.sourceApp,
          contentText: record.contentText,
          ...(record.serverFileId ? {serverFileId: record.serverFileId} : {}),
          isExecutable: record.isExecutable,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('File cloud sync deferred:', err);
      }
    }
    return record;
  }

  async updateFileContent(fileId: string, contentText: string): Promise<void> {
    const clipped = contentText.slice(0, 48000);
    this.files.update((list) =>
      list.map((f) =>
        f.id === fileId
          ? {...f, contentText: clipped, size: new Blob([clipped]).size, updatedAt: new Date().toISOString()}
          : f,
      ),
    );
    const user = this.firebaseUser();
    if (user && !this.needsOnboarding()) {
      try {
        const {db} = getFirebaseClients();
        const target = this.files().find((f) => f.id === fileId);
        if (target) {
          await setDoc(
            doc(db, 'users', user.uid, 'files', fileId),
            {
              contentText: clipped,
              size: target.size,
              updatedAt: serverTimestamp(),
            },
            {merge: true},
          );
        }
      } catch (err) {
        console.warn('File update cloud sync deferred:', err);
      }
    }
  }

  async deleteFile(fileId: string): Promise<void> {
    this.files.update((list) => list.filter((f) => f.id !== fileId));
    const user = this.firebaseUser();
    if (user && !this.needsOnboarding()) {
      try {
        const {db} = getFirebaseClients();
        await deleteDoc(doc(db, 'users', user.uid, 'files', fileId));
      } catch (err) {
        console.warn('File delete cloud sync deferred:', err);
      }
    }
  }

  // Dynamic Scripts Mutations
  async saveScript(input: {
    id?: string;
    name: string;
    kind: ScriptKind;
    description: string;
    code: string;
  }): Promise<DynamicScriptRecord> {
    const id = input.id || `scr_${Date.now().toString(36)}`;
    const now = new Date().toISOString();
    const record: DynamicScriptRecord = {
      id,
      name: input.name.slice(0, 100),
      kind: input.kind,
      description: input.description.slice(0, 300),
      code: input.code.slice(0, 48000),
      createdAt: now,
      updatedAt: now,
    };

    this.scripts.update((list) => {
      const idx = list.findIndex((s) => s.id === id);
      if (idx >= 0) {
        const next = [...list];
        next[idx] = {...list[idx], ...record, createdAt: list[idx].createdAt};
        return next;
      }
      return [record, ...list];
    });

    const user = this.firebaseUser();
    if (user && !this.needsOnboarding()) {
      try {
        const {db} = getFirebaseClients();
        await setDoc(doc(db, 'users', user.uid, 'scripts', id), {
          ownerId: user.uid,
          name: record.name,
          kind: record.kind,
          description: record.description,
          code: record.code,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Script cloud sync deferred:', err);
      }
    }
    return record;
  }

  notify(title: string, detail: string, kind: 'info' | 'success' | 'error' = 'info'): void {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    this.toasts.update((list) => [...list.slice(-3), {id, title, detail, kind}]);
    setTimeout(() => {
      this.toasts.update((list) => list.filter((t) => t.id !== id));
    }, 3800);
  }

  // Execute dynamic JS against the live MahigoOS API
  executeDynamicJs(code: string): {ok: true; output: string} | {ok: false; error: string} {
    try {
      const api = this.createDynamiRuntimeApi();
      const fn = new Function('MahigoOS', `return (function() {\n${code}\n})();`);
      const res = fn(api);
      const output =
        res === undefined ? 'Executed (void)' : typeof res === 'string' ? res : JSON.stringify(res, null, 2);
      return {ok: true, output};
    } catch (err) {
      return {ok: false, error: err instanceof Error ? err.message : String(err)};
    }
  }

  private createDynamiRuntimeApi() {
    return {
      version: 'Mahigo Dynami OS 2026',
      apps: OS_APPS_CATALOG.map((a) => ({id: a.id, name: a.name, category: a.category, url: a.url})),
      theme: {
        current: () => this.themeId(),
        mode: () => this.colorMode(),
        set: (id: GemstoneThemeId) => this.setTheme(id),
        setMode: (mode: ColorMode) => this.setColorMode(mode),
        toggleMode: () => this.toggleColorMode(),
      },
      cursor: {
        setStyle: (style: CursorStyle) => this.setCursorStyle(style),
        toggle: () => this.toggleCursor(),
      },
      window: {
        list: () => this.windows().map((w) => ({id: w.windowId, appId: w.appId, title: w.title})),
        open: (appId: string, url?: string) => this.openApp(appId, url ? {initialUrl: url} : undefined),
        close: (windowId: string) => this.closeWindow(windowId),
        closeAll: () => this.windows.set([]),
      },
      fs: {
        list: () => this.files().map((f) => ({name: f.name, folder: f.folder, size: f.size})),
        write: (name: string, contentText: string, folder: OsFolder = 'Documents') =>
          this.addFile({
            name,
            folder,
            mimeType: name.endsWith('.js') ? 'application/javascript' : 'text/plain',
            size: contentText.length,
            sourceApp: 'Dynami JS API',
            contentText,
          }),
      },
      atmos: {
        play: (kind: 'click' | 'open' | 'close' | 'download' | 'error' | 'notify') =>
          this.atmos.playSpatialTone(kind),
        sweep: () => this.atmos.playSpatialSweepTest(),
        setPreset: (p: 'cinema' | 'music' | 'gaming' | 'voice' | 'studio' | 'bypass') =>
          this.atmos.setPreset(p),
      },
      notify: (title: string, detail: string) => this.notify(title, detail, 'info'),
    };
  }

  private exposeGlobalDynamiApi(): void {
    (window as unknown as Record<string, unknown>)['MahigoOS'] = this.createDynamiRuntimeApi();
  }
}
