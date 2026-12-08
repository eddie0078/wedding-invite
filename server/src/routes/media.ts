import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Router, type RequestHandler } from 'express';
import type Database from 'better-sqlite3';
import multer from 'multer';
import { nanoid } from 'nanoid';
import {
  AUDIO_PRESETS,
  type AudioMode,
  type AudioPresetsResponse,
  type UploadAudioResponse,
  type UploadSlidesResponse,
} from '@wedding/shared';
import { getSlidesForInvitation, type InvitationRow } from '../db.js';
import { requireEditAuth } from '../middleware/auth.js';
import { deleteMediaFile, processImageBuffer } from '../services/imageProcessor.js';

const MAX_SLIDES_PER_INVITE = 20;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB
const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // 15MB

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/heic',
  'image/heif',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/vnd.wave',
  'audio/ogg',
  'application/ogg',
]);

const ALLOWED_AUDIO_EXTS = new Set(['.mp3', '.m4a', '.wav', '.ogg']);

const IMAGE_EXTENSIONS = new Set(['.webp', '.jpg', '.jpeg', '.png', '.avif', '.gif']);
const AUDIO_EXTENSIONS = new Set(['.mp3', '.m4a', '.wav', '.ogg']);

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: MAX_SLIDES_PER_INVITE,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIMES.has(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported image type: ${file.mimetype}`));
    }
  },
});

const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_AUDIO_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = ALLOWED_AUDIO_MIMES.has(file.mimetype.toLowerCase());
    const extOk = ALLOWED_AUDIO_EXTS.has(ext);
    if (mimeOk || extOk) {
      cb(null, true);
    } else {
      cb(new Error(`Unsupported audio format. Allowed: MP3, M4A, WAV, OGG`));
    }
  },
});

export function createAudioPresetsRouter(): Router {
  const router = Router();
  router.get('/presets', (_req, res) => {
    const response: AudioPresetsResponse = { presets: AUDIO_PRESETS };
    res.json(response);
  });
  return router;
}

const noopMiddleware: RequestHandler = (_req, _res, next) => next();

export function createMediaUploadRouter(
  db: Database.Database,
  uploadsDir: string,
  options?: { uploadLimiter?: RequestHandler },
): Router {
  const router = Router();
  const auth = requireEditAuth(db);
  const uploadLimiter = options?.uploadLimiter ?? noopMiddleware;

  // Batch upload pre-wedding photos (multipart field: "photos")
  router.post('/:slug/slides', uploadLimiter, auth, photoUpload.array('photos', MAX_SLIDES_PER_INVITE), async (req, res) => {
    const row = res.locals.invitationRow as InvitationRow;
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];

    if (files.length === 0) {
      res.status(400).json({ error: 'No photos uploaded (expected multipart field "photos")' });
      return;
    }

    const existingCountRow = db
      .prepare('SELECT COUNT(*) as cnt FROM slides WHERE invitation_id = ?')
      .get(row.id) as { cnt: number };

    if (existingCountRow.cnt + files.length > MAX_SLIDES_PER_INVITE) {
      res.status(400).json({
        error: `Maximum ${MAX_SLIDES_PER_INVITE} slides allowed per invitation (currently ${existingCountRow.cnt})`,
      });
      return;
    }

    const maxOrderRow = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) as maxOrder FROM slides WHERE invitation_id = ?')
      .get(row.id) as { maxOrder: number };
    let nextOrder = maxOrderRow.maxOrder + 1;

    const processedItems: Array<{
      id: string;
      sortOrder: number;
      imageFullPath: string;
      imageThumbPath: string;
      width: number;
      height: number;
    }> = [];

    for (const file of files) {
      const processed = await processImageBuffer(file.buffer, row.id, uploadsDir);
      processedItems.push({
        id: nanoid(12),
        sortOrder: nextOrder++,
        imageFullPath: processed.imageFullPath,
        imageThumbPath: processed.imageThumbPath,
        width: processed.width,
        height: processed.height,
      });
    }

    const now = new Date().toISOString();
    const insertTx = db.transaction(() => {
      const stmt = db.prepare(`
        INSERT INTO slides (
          id, invitation_id, sort_order,
          image_full_path, image_thumb_path, width, height,
          focal_x, focal_y, caption, date_label, motion_preset, duration_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0.5, 0.5, '', '', 'auto', NULL)
      `);

      for (const item of processedItems) {
        stmt.run(
          item.id,
          row.id,
          item.sortOrder,
          item.imageFullPath,
          item.imageThumbPath,
          item.width,
          item.height,
        );
      }

      const ogCover = row.og_cover_slide_id ?? processedItems[0]?.id ?? null;
      db.prepare('UPDATE invitations SET og_cover_slide_id = ?, updated_at = ? WHERE id = ?').run(
        ogCover,
        now,
        row.id,
      );
    });

    insertTx();

    const slides = getSlidesForInvitation(db, row.id);
    const response: UploadSlidesResponse = { slides };
    res.status(201).json(response);
  });

  // Upload custom soundtrack file (multipart field: "audio")
  router.post('/:slug/audio', uploadLimiter, auth, audioUpload.single('audio'), async (req, res) => {
    const row = res.locals.invitationRow as InvitationRow;
    const file = req.file;

    if (!file) {
      res.status(400).json({ error: 'No audio file uploaded (expected multipart field "audio")' });
      return;
    }

    let ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_AUDIO_EXTS.has(ext)) {
      const mime = file.mimetype.toLowerCase();
      if (mime.includes('wav')) ext = '.wav';
      else if (mime.includes('ogg')) ext = '.ogg';
      else if (mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')) ext = '.m4a';
      else ext = '.mp3';
    }

    const inviteDir = path.join(uploadsDir, row.id);
    await fsp.mkdir(inviteDir, { recursive: true });

    const filename = `audio-${nanoid(10)}${ext}`;
    const relPath = `${row.id}/${filename}`;
    const absPath = path.join(inviteDir, filename);

    await fsp.writeFile(absPath, file.buffer);

    // Clean up previous custom audio file if one existed
    if (row.audio_file_path) {
      await deleteMediaFile(row.audio_file_path, uploadsDir);
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE invitations
      SET audio_mode = 'custom',
          audio_file_path = ?,
          audio_original_name = ?,
          updated_at = ?
      WHERE id = ?
    `).run(relPath, file.originalname, now, row.id);

    const response: UploadAudioResponse = {
      audioMode: 'custom',
      audioUrl: `/media/${relPath}`,
      audioOriginalName: file.originalname,
      audioStartSec: row.audio_start_sec,
    };
    res.status(201).json(response);
  });

  // Delete custom soundtrack file and reset to preset/none
  router.delete('/:slug/audio', auth, async (_req, res) => {
    const row = res.locals.invitationRow as InvitationRow;

    if (row.audio_file_path) {
      await deleteMediaFile(row.audio_file_path, uploadsDir);
    }

    const nextMode: AudioMode = row.audio_preset_id ? 'preset' : 'none';
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE invitations
      SET audio_mode = ?,
          audio_file_path = NULL,
          audio_original_name = NULL,
          updated_at = ?
      WHERE id = ?
    `).run(nextMode, now, row.id);

    res.json({ deleted: true, audioMode: nextMode });
  });

  return router;
}

/**
 * Safely serves uploaded media files from uploadsDir under /media/*.
 * - Prevents directory traversal
 * - Immutable cache headers for processed images
 * - HTTP Range (206 Partial Content) support for audio via res.sendFile
 */
export function createMediaStaticRouter(uploadsDir: string): Router {
  const router = Router();
  const resolvedRoot = path.resolve(uploadsDir);

  router.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }

    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(req.path);
    } catch {
      res.status(400).json({ error: 'Malformed media path' });
      return;
    }

    if (decodedPath.includes('\0')) {
      res.status(400).json({ error: 'Invalid media path' });
      return;
    }

    const relative = decodedPath.replace(/^\/+/, '');
    if (!relative) {
      res.status(404).json({ error: 'Media file not found' });
      return;
    }

    const absPath = path.resolve(resolvedRoot, relative);
    if (!absPath.startsWith(resolvedRoot + path.sep)) {
      res.status(403).json({ error: 'Forbidden media path' });
      return;
    }

    let stat: fs.Stats;
    try {
      stat = fs.statSync(absPath);
    } catch {
      res.status(404).json({ error: 'Media file not found' });
      return;
    }

    if (!stat.isFile()) {
      res.status(404).json({ error: 'Media file not found' });
      return;
    }

    const ext = path.extname(absPath).toLowerCase();
    if (IMAGE_EXTENSIONS.has(ext)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (AUDIO_EXTENSIONS.has(ext)) {
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }

    res.sendFile(absPath, (err) => {
      if (err && !res.headersSent) {
        const status = (err as { status?: number }).status ?? 500;
        res.status(status).json({ error: 'Failed to serve media file' });
      }
    });
  });

  return router;
}
