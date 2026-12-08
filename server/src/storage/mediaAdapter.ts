import fsp from 'node:fs/promises';
import path from 'node:path';
import { del, put } from '@vercel/blob';

export interface MediaAdapter {
  readonly kind: 'local' | 'vercel-blob';
  saveBuffer(key: string, buffer: Buffer, contentType: string): Promise<string>;
  deleteUrl(url: string | null | undefined): Promise<void>;
}

/**
 * Normalizes a stored media reference into a browser-accessible URL.
 * - Full http(s) URLs (e.g. Vercel Blob public URLs) are returned unchanged.
 * - Already-prefixed `/media/...` paths are returned unchanged.
 * - Legacy relative keys (e.g. `invId/file.webp`) are prefixed with `/media/`.
 */
export function normalizeMediaUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl) || pathOrUrl.startsWith('/')) {
    return pathOrUrl;
  }
  return `/media/${pathOrUrl}`;
}

export function createLocalMediaAdapter(uploadsDir: string): MediaAdapter {
  const resolvedRoot = path.resolve(uploadsDir);

  return {
    kind: 'local',

    async saveBuffer(key: string, buffer: Buffer, _contentType: string): Promise<string> {
      const normalizedKey = key.replace(/^\/+/, '');
      const absPath = path.resolve(resolvedRoot, normalizedKey);
      if (!absPath.startsWith(resolvedRoot + path.sep)) {
        throw new Error(`Invalid media key: ${key}`);
      }
      await fsp.mkdir(path.dirname(absPath), { recursive: true });
      await fsp.writeFile(absPath, buffer);
      return `/media/${normalizedKey}`;
    },

    async deleteUrl(url: string | null | undefined): Promise<void> {
      if (!url || /^https?:\/\//i.test(url)) return;
      const relative = url.startsWith('/media/')
        ? url.slice('/media/'.length)
        : url.replace(/^\/+/, '');
      if (!relative) return;

      const resolvedTarget = path.resolve(resolvedRoot, relative);
      if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
        return;
      }

      try {
        await fsp.unlink(resolvedTarget);
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
          throw err;
        }
      }
    },
  };
}

export function createVercelBlobAdapter(): MediaAdapter {
  return {
    kind: 'vercel-blob',

    async saveBuffer(key: string, buffer: Buffer, contentType: string): Promise<string> {
      const normalizedKey = key.replace(/^\/+/, '');
      const blob = await put(normalizedKey, buffer, {
        access: 'public',
        contentType,
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      return blob.url;
    },

    async deleteUrl(url: string | null | undefined): Promise<void> {
      if (!url || !/^https?:\/\//i.test(url)) return;
      try {
        await del(url);
      } catch (err) {
        console.warn('Failed to delete Vercel Blob URL:', url, err);
      }
    },
  };
}

export function createMediaAdapter(
  uploadsDir: string,
  options?: { forceLocal?: boolean },
): MediaAdapter {
  if (!options?.forceLocal && process.env.BLOB_READ_WRITE_TOKEN) {
    return createVercelBlobAdapter();
  }
  return createLocalMediaAdapter(uploadsDir);
}
