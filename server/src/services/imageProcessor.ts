import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { nanoid } from 'nanoid';

export interface ProcessedImageResult {
  imageFullPath: string;
  imageThumbPath: string;
  width: number;
  height: number;
}

/**
 * Processes an image buffer with EXIF auto-rotation into dual WebP outputs:
 * - full: max 1920px longest edge, quality 82
 * - thumb: max 400px longest edge, quality 75
 */
export async function processImageBuffer(
  buffer: Buffer,
  invitationId: string,
  uploadsDir: string,
): Promise<ProcessedImageResult> {
  const inviteDir = path.join(uploadsDir, invitationId);
  await fs.mkdir(inviteDir, { recursive: true });

  const fileId = nanoid(12);
  const fullFilename = `${fileId}-full.webp`;
  const thumbFilename = `${fileId}-thumb.webp`;
  const fullAbsPath = path.join(inviteDir, fullFilename);
  const thumbAbsPath = path.join(inviteDir, thumbFilename);

  const fullInfo = await sharp(buffer)
    .rotate()
    .resize({
      width: 1920,
      height: 1920,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toFile(fullAbsPath);

  await sharp(buffer)
    .rotate()
    .resize({
      width: 400,
      height: 400,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 75 })
    .toFile(thumbAbsPath);

  return {
    imageFullPath: `${invitationId}/${fullFilename}`,
    imageThumbPath: `${invitationId}/${thumbFilename}`,
    width: fullInfo.width,
    height: fullInfo.height,
  };
}

export async function processImageFile(
  filePath: string,
  invitationId: string,
  uploadsDir: string,
): Promise<ProcessedImageResult> {
  const buffer = await fs.readFile(filePath);
  return processImageBuffer(buffer, invitationId, uploadsDir);
}

/**
 * Safely deletes a stored media file relative to uploadsDir.
 * Prevents path traversal and ignores missing files.
 */
export async function deleteMediaFile(
  relativePath: string | null | undefined,
  uploadsDir: string,
): Promise<void> {
  if (!relativePath) return;
  const resolvedRoot = path.resolve(uploadsDir);
  const resolvedTarget = path.resolve(resolvedRoot, relativePath);
  if (!resolvedTarget.startsWith(resolvedRoot + path.sep)) {
    return;
  }
  try {
    await fs.unlink(resolvedTarget);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
      throw err;
    }
  }
}
