export interface OhMyZshTheme {
  id: string;
  name: string;
  bg: string;
  fg: string;
  promptPrimary: string;
  promptSecondary: string;
  promptAccent: string;
  syntaxCmd: string;
  syntaxArg: string;
  syntaxError: string;
}

export const OH_MY_ZSH_THEMES: OhMyZshTheme[] = [
  {
    id: 'azurite-crystal',
    name: 'Azurite Crystal',
    bg: '#060c1a',
    fg: '#e8f0ff',
    promptPrimary: '#3b82f6',
    promptSecondary: '#c97f4a',
    promptAccent: '#60a5fa',
    syntaxCmd: '#34d399',
    syntaxArg: '#93c5fd',
    syntaxError: '#f87171',
  },
  {
    id: 'agnoster',
    name: 'Agnoster Powerline',
    bg: '#0d1117',
    fg: '#f0f6fc',
    promptPrimary: '#2563eb',
    promptSecondary: '#10b981',
    promptAccent: '#f59e0b',
    syntaxCmd: '#4ade80',
    syntaxArg: '#7dd3fc',
    syntaxError: '#fb7185',
  },
  {
    id: 'powerlevel10k-lean',
    name: 'Powerlevel10k Lean',
    bg: '#0a0d14',
    fg: '#e2e8f0',
    promptPrimary: '#06b6d4',
    promptSecondary: '#a78bfa',
    promptAccent: '#fbbf24',
    syntaxCmd: '#2dd4bf',
    syntaxArg: '#cbd5e1',
    syntaxError: '#f43f5e',
  },
  {
    id: 'robbyrussell',
    name: 'RobbyRussell Classic',
    bg: '#101418',
    fg: '#f8fafc',
    promptPrimary: '#22c55e',
    promptSecondary: '#38bdf8',
    promptAccent: '#ef4444',
    syntaxCmd: '#4ade80',
    syntaxArg: '#e2e8f0',
    syntaxError: '#f87171',
  },
  {
    id: 'dracula-obsidian',
    name: 'Dracula Obsidian',
    bg: '#14121d',
    fg: '#f8f8f2',
    promptPrimary: '#bd93f9',
    promptSecondary: '#ff79c6',
    promptAccent: '#50fa7b',
    syntaxCmd: '#50fa7b',
    syntaxArg: '#f1fa8c',
    syntaxError: '#ff5555',
  },
  {
    id: 'emerald-matrix',
    name: 'Emerald Matrix',
    bg: '#04120c',
    fg: '#d1fae5',
    promptPrimary: '#10b981',
    promptSecondary: '#d4af37',
    promptAccent: '#34d399',
    syntaxCmd: '#34d399',
    syntaxArg: '#a7f3d0',
    syntaxError: '#fb7185',
  },
  {
    id: 'pearl-minimal',
    name: 'Pearl Light Ink',
    bg: '#f8f7f4',
    fg: '#18181b',
    promptPrimary: '#1d4ed8',
    promptSecondary: '#9a5829',
    promptAccent: '#047857',
    syntaxCmd: '#047857',
    syntaxArg: '#334155',
    syntaxError: '#dc2626',
  },
];

export const OH_MY_ZSH_PLUGINS = [
  'git',
  'zsh-autosuggestions',
  'zsh-syntax-highlighting',
  'node',
  'playwright',
  'atmos',
  'wasm-posix',
  'mahigo-dynami',
];

export const KNOWN_ZSH_COMMANDS = new Set([
  'help',
  'ls',
  'cd',
  'pwd',
  'cat',
  'touch',
  'rm',
  'echo',
  'clear',
  'whoami',
  'uname',
  'date',
  'env',
  'history',
  'grep',
  'find',
  'wc',
  'omz',
  'theme',
  'mode',
  'open',
  'js',
  'node',
  'zsh',
  'sh',
  'source',
  'wasm-bench',
  'atmos',
  'playwright',
]);

// Minimal valid WebAssembly binary containing exported `fib(n: i32) -> i32`
// Compiled WAT: (module (func (export "fib") (param i32) (result i32) ...))
const WASM_FIB_BYTES = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, // magic \0asm
  0x01, 0x00, 0x00, 0x00, // version 1
  0x01, 0x06, 0x01, 0x60, 0x01, 0x7f, 0x01, 0x7f, // type section: (i32) -> i32
  0x03, 0x02, 0x01, 0x00, // func section: func 0 uses type 0
  0x07, 0x07, 0x01, 0x03, 0x66, 0x69, 0x62, 0x00, 0x00, // export "fib"
  0x0a, 0x1e, 0x01, 0x1c, 0x00, // code section (30 bytes, body 28 bytes)
  0x20, 0x00, 0x41, 0x02, 0x49, // local.get 0; i32.const 2; i32.lt_u
  0x04, 0x40, // if
  0x20, 0x00, 0x0f, // local.get 0; return
  0x0b, // end
  0x20, 0x00, 0x41, 0x01, 0x6b, 0x10, 0x00, // fib(n - 1)
  0x20, 0x00, 0x41, 0x02, 0x6b, 0x10, 0x00, // fib(n - 2)
  0x6a, // i32.add
  0x0b, // end func
]);

let wasmFibFn: ((n: number) => number) | null = null;

export async function runWasmBenchmark(n: number): Promise<{n: number; value: number; ms: number}> {
  const clamped = Math.max(1, Math.min(36, Math.floor(n) || 28));
  if (!wasmFibFn) {
    const inst = await WebAssembly.instantiate(WASM_FIB_BYTES);
    wasmFibFn = inst.instance.exports['fib'] as (v: number) => number;
  }
  const t0 = performance.now();
  const value = wasmFibFn(clamped);
  const ms = Number((performance.now() - t0).toFixed(3));
  return {n: clamped, value, ms};
}

export function getAutosuggestion(input: string, history: string[], fileNames: string[]): string {
  const trimmed = input;
  if (!trimmed) return '';
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].startsWith(trimmed) && history[i] !== trimmed) {
      return history[i].slice(trimmed.length);
    }
  }
  const candidates = [
    'omz theme agnoster',
    'omz plugin list',
    'wasm-bench 32',
    'atmos sweep',
    'theme ruby',
    'mode light',
    'open perplexity',
    ...fileNames.map((f) => `./${f}`),
  ];
  const found = candidates.find((c) => c.startsWith(trimmed) && c !== trimmed);
  return found ? found.slice(trimmed.length) : '';
}

export function tokenizeZshInput(input: string): {cmd: string; rest: string; validCmd: boolean} {
  const match = input.match(/^(\s*\S+)(.*)$/);
  if (!match) return {cmd: input, rest: '', validCmd: true};
  const rawCmd = match[1];
  const bare = rawCmd.trim();
  const validCmd =
    KNOWN_ZSH_COMMANDS.has(bare) || bare.startsWith('./') || bare.startsWith('MahigoOS');
  return {cmd: rawCmd, rest: match[2], validCmd};
}
