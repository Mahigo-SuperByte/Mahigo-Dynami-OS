import {mkdirSync, writeFileSync, readFileSync, existsSync} from 'node:fs';
import {join, resolve, sep, basename} from 'node:path';
import {randomUUID} from 'node:crypto';

export interface VaultFileRecord {
  serverFileId: string;
  name: string;
  mimeType: string;
  size: number;
  folder: string;
  sourceApp: string;
  contentText: string;
  isExecutable: boolean;
  createdAt: string;
}

const VAULT_DIR = resolve(process.cwd(), '.mahigo-vault');

function ensureVaultDir(): void {
  if (!existsSync(VAULT_DIR)) {
    mkdirSync(VAULT_DIR, {recursive: true});
  }
}

export function sanitizeFileName(rawName: string): string {
  const base = basename(rawName || 'untitled.txt').replace(/[\0<>:"/\\|?*]+/g, '_').trim();
  return base.slice(0, 160) || 'untitled.txt';
}

export function sanitizeServerFileId(id: string): string | null {
  if (!id || typeof id !== 'string') return null;
  if (!/^[a-zA-Z0-9_-]{4,120}$/.test(id)) return null;
  return id;
}

export function resolveVaultPath(serverFileId: string): string | null {
  ensureVaultDir();
  const safeId = sanitizeServerFileId(serverFileId);
  if (!safeId) return null;
  const resolved = resolve(VAULT_DIR, safeId);
  if (!resolved.startsWith(VAULT_DIR + sep)) {
    return null;
  }
  return resolved;
}

export function saveBufferToVault(params: {
  name: string;
  mimeType: string;
  folder: string;
  sourceApp: string;
  buffer: Buffer;
}): VaultFileRecord {
  ensureVaultDir();
  const safeName = sanitizeFileName(params.name);
  const serverFileId = `mhf_${randomUUID().replace(/-/g, '')}`;
  const targetPath = resolveVaultPath(serverFileId);
  if (!targetPath) {
    throw new Error('Invalid vault path');
  }
  writeFileSync(targetPath, params.buffer);

  const isTextLike =
    params.mimeType.startsWith('text/') ||
    params.mimeType.includes('json') ||
    params.mimeType.includes('javascript') ||
    params.mimeType.includes('xml') ||
    params.mimeType.includes('svg') ||
    /\.(txt|md|json|js|ts|zsh|sh|html|css|csv|py|yaml|yml|log)$/i.test(safeName);

  const contentText = isTextLike
    ? params.buffer.toString('utf8').slice(0, 45000)
    : `[Binary ${params.mimeType || 'application/octet-stream'} · ${params.buffer.byteLength} bytes]`;

  const isExecutable = /\.(js|mjs|sh|zsh|pw\.js)$/i.test(safeName);

  const meta: VaultFileRecord = {
    serverFileId,
    name: safeName,
    mimeType: params.mimeType || 'application/octet-stream',
    size: params.buffer.byteLength,
    folder: params.folder || 'Downloads',
    sourceApp: params.sourceApp || 'System',
    contentText,
    isExecutable,
    createdAt: new Date().toISOString(),
  };

  writeFileSync(`${targetPath}.meta.json`, JSON.stringify(meta), 'utf8');
  return meta;
}

export function readVaultFile(serverFileId: string): {meta: VaultFileRecord; buffer: Buffer} | null {
  const targetPath = resolveVaultPath(serverFileId);
  if (!targetPath || !existsSync(targetPath)) return null;
  const metaPath = `${targetPath}.meta.json`;
  if (!existsSync(metaPath)) return null;
  const meta = JSON.parse(readFileSync(metaPath, 'utf8')) as VaultFileRecord;
  const buffer = readFileSync(targetPath);
  return {meta, buffer};
}
