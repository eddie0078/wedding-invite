import fs from 'node:fs/promises';
import sharp from 'sharp';
import { nanoid } from 'nanoid';
import type { MediaAdapter } from '../storage/mediaAdapter.js';

export interface ProcessedImageResult {
  imageFullUrl: string;
  imageThumbUrl: string;
  width: number;
  height: number;
}

/**
 * Processes an image buffer with EXIF auto-rotation into dual WebP outputs
 * and stores them via the configured MediaAdapter (local disk or Vercel Blob):
 * - full: max 1920px longest edge, quality 82
 * - thumb: max 400px longest edge, quality 75
 */
export async function processImageBuffer(
  buffer: Buffer,
  invitationId: string,
  media: MediaAdapter,
): Promise<ProcessedImageResult> {
  const fileId = nanoid(12);
  const fullKey = `${invitationId}/${fileId}-full.webp`;
  const thumbKey = `${invitationId}/${fileId}-thumb.webp`;

  const [fullResult, thumbBuffer] = await Promise.all([
    sharp(buffer)
      .rotate()
      .resize({
        width: 1920,
        height: 1920,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer({ resolveWithObject: true }),
    sharp(buffer)
      .rotate()
      .resize({
        width: 400,
        height: 400,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 75 })
      .toBuffer(),
  ]);

  const [imageFullUrl, imageThumbUrl] = await Promise.all([
    media.saveBuffer(fullKey, fullResult.data, 'image/webp'),
    media.saveBuffer(thumbKey, thumbBuffer, 'image/webp'),
  ]);

  return {
    imageFullUrl,
    imageThumbUrl,
    width: fullResult.info.width,
    height: fullResult.info.height,
  };
}

export async function processImageFile(
  filePath: string,
  invitationId: string,
  media: MediaAdapter,
): Promise<ProcessedImageResult> {
  const buffer = await fs.readFile(filePath);
  return processImageBuffer(buffer, invitationId, media);
}
