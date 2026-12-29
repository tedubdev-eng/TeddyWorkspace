import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';
import { sha256 } from '../utils/security.js';

export type StorageBucket = 'files' | 'attachments' | 'exports' | 'temp';

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.txt',
  '.md',
  '.json',
  '.yaml',
  '.yml',
  '.csv',
  '.docx',
  '.xlsx',
  '.pptx',
  '.xml',
  '.conf',
  '.ini',
  '.excalidraw',
  '.excalidrawlib',
  '.zip',
]);

function getSupabaseAuthHeaders(): Record<string, string> {
  const key = env.SUPABASE_SERVICE_ROLE_KEY.trim();
  // Las claves modernas sb_secret_* se envían en `apikey`; las JWT legacy (service_role) en ambos.
  if (key.startsWith('sb_secret_')) {
    return { apikey: key };
  }
  return { Authorization: `Bearer ${key}`, apikey: key };
}

function getSupabaseStorageEndpoint(storageKey: string): string {
  const base = env.SUPABASE_URL.replace(/\/+$/, '');
  const encodedKey = storageKey
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return `${base}/storage/v1/object/${encodeURIComponent(env.SUPABASE_STORAGE_BUCKET)}/${encodedKey}`;
}

export async function ensureStorageDirectories(): Promise<void> {
  if (env.isSupabaseStorageConfigured || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return;
  }
  const buckets: StorageBucket[] = ['files', 'attachments', 'exports', 'temp'];
  await Promise.all(
    buckets.map((bucket) => fs.mkdir(path.join(env.storageRootAbs, bucket), { recursive: true }))
  );
}

export function assertAllowedExtension(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw Errors.badRequest(`Tipo de archivo no permitido (${ext || 'sin extensión'}).`);
  }
  return ext;
}

export function resolveSafeStoragePath(storageKey: string): string {
  const normalized = storageKey.replace(/\\/g, '/').replace(/^\/+/, '');
  const resolved = path.resolve(env.storageRootAbs, normalized);
  const rootWithSep = env.storageRootAbs.endsWith(path.sep)
    ? env.storageRootAbs
    : `${env.storageRootAbs}${path.sep}`;
  if (!resolved.startsWith(rootWithSep)) {
    throw Errors.forbidden('Ruta de almacenamiento inválida.');
  }
  return resolved;
}

export async function saveBufferToPrivateStorage(
  bucket: StorageBucket,
  originalName: string,
  buffer: Buffer,
  mimeType = 'application/octet-stream'
): Promise<{ storageKey: string; sha256Hash: string; sizeBytes: number; ext: string }> {
  const ext = assertAllowedExtension(originalName);
  const datePrefix = new Date().toISOString().slice(0, 7); // YYYY-MM
  const fileName = `${crypto.randomUUID()}${ext}`;
  const storageKey = `${bucket}/${datePrefix}/${fileName}`;
  const sha256Hash = sha256(buffer);

  if (env.isSupabaseStorageConfigured) {
    const res = await fetch(getSupabaseStorageEndpoint(storageKey), {
      method: 'POST',
      headers: {
        ...getSupabaseAuthHeaders(),
        'Content-Type': mimeType,
        'x-upsert': 'false',
      },
      body: new Uint8Array(buffer),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw Errors.badRequest(`No se pudo subir el archivo a Supabase Storage (${res.status}): ${detail}`);
    }
    return {
      storageKey,
      sha256Hash,
      sizeBytes: buffer.byteLength,
      ext,
    };
  }

  if (process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    throw Errors.badRequest(
      'Supabase Storage no está configurado en el servidor (faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY).'
    );
  }

  const absPath = resolveSafeStoragePath(storageKey);
  await fs.mkdir(path.dirname(absPath), { recursive: true });
  await fs.writeFile(absPath, buffer, { flag: 'wx' });

  return {
    storageKey,
    sha256Hash,
    sizeBytes: buffer.byteLength,
    ext,
  };
}

export async function readBufferFromPrivateStorage(storageKey: string): Promise<Buffer> {
  if (env.isSupabaseStorageConfigured) {
    const res = await fetch(getSupabaseStorageEndpoint(storageKey), {
      method: 'GET',
      headers: getSupabaseAuthHeaders(),
    });
    if (res.status === 404) {
      throw Errors.notFound('El archivo físico no existe en Supabase Storage.');
    }
    if (!res.ok) {
      throw Errors.badRequest(`No se pudo descargar el archivo desde Supabase Storage (${res.status}).`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  const absPath = resolveSafeStoragePath(storageKey);
  try {
    return await fs.readFile(absPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      throw Errors.notFound('El archivo físico no existe en el almacenamiento del servidor.');
    }
    throw err;
  }
}

export async function deleteFromPrivateStorage(storageKey: string): Promise<void> {
  if (env.isSupabaseStorageConfigured) {
    await fetch(getSupabaseStorageEndpoint(storageKey), {
      method: 'DELETE',
      headers: getSupabaseAuthHeaders(),
    });
    return;
  }

  const absPath = resolveSafeStoragePath(storageKey);
  try {
    await fs.unlink(absPath);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err;
    }
  }
}
