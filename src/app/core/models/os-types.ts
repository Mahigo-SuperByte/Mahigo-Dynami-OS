export type GemstoneThemeId =
  | 'azurite'
  | 'pearl'
  | 'opal'
  | 'obsidian'
  | 'quartz'
  | 'sapphire'
  | 'ruby'
  | 'aquamarine'
  | 'lapis-lazuli'
  | 'topaz'
  | 'peridot'
  | 'emerald'
  | 'amethyst'
  | 'rhodonium';

export type ColorMode = 'dark' | 'light';
export type CursorStyle = 'crystal' | 'orbital' | 'dot' | 'crosshair';
export type OsFolder = 'Downloads' | 'Documents' | 'Scripts' | 'Media' | 'Browser Captures' | 'Imported';
export type ScriptKind = 'js-function' | 'zsh-script' | 'playwright-auto';

export interface ThemePaletteTokens {
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  accent: string;
  accentSoft: string;
  accentContrast: string;
  secondary: string;
  text: string;
  muted: string;
  scrim: string;
}

export interface GemstoneThemeConfig {
  id: GemstoneThemeId;
  name: string;
  mineralNote: string;
  swatch: string;
  wallpaperDark: string;
  wallpaperLight: string;
  dark: ThemePaletteTokens;
  light: ThemePaletteTokens;
}

export type AppCategory =
  | 'System'
  | 'AI & Research'
  | 'Design & Media'
  | 'Utilities & PDF'
  | 'Security & Web'
  | 'Learning & Career'
  | 'Gaming & Creative';

export interface OsAppDefinition {
  id: string;
  name: string;
  category: AppCategory;
  icon: string;
  accent: string;
  description: string;
  isSystem: boolean;
  url?: string;
  defaultWidth: number;
  defaultHeight: number;
  sampleAutomation?: string;
}

export interface OsWindowState {
  windowId: string;
  appId: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  minimized: boolean;
  maximized: boolean;
  pinned: boolean;
  initialUrl?: string;
  initialFileId?: string;
}

export interface OsFileRecord {
  id: string;
  name: string;
  folder: OsFolder;
  mimeType: string;
  size: number;
  sourceApp: string;
  contentText: string;
  serverFileId?: string;
  isExecutable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DynamicScriptRecord {
  id: string;
  name: string;
  kind: ScriptKind;
  description: string;
  code: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  handle: string;
  email: string;
  avatarGem: GemstoneThemeId;
  isGuestPreview?: boolean;
}

export type AtmosPresetId = 'cinema' | 'music' | 'gaming' | 'voice' | 'studio' | 'bypass';

export type SurroundFormatId =
  | 'dolby-atmos-7.1.4'
  | 'openal-hrtf-3d'
  | 'cinema-5.1'
  | 'binaural-stereo';

export interface AtmosSpeakerChannel {
  id: string;
  label: string;
  group: 'Front' | 'Surround' | 'Rear' | 'Height' | 'LFE';
  x: number;
  y: number;
  z: number;
  level: number;
}
