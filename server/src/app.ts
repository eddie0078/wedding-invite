import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import multer from 'multer';
import { DEFAULT_CLIENT_DIST_DIR, resolveDataPaths, resolvePublicBaseUrl } from './config.js';
import { getPublicInvitationBySlug, seedDemoInvitation } from './db.js';
import { createRateLimiter, parsePositiveIntEnv } from './middleware/rateLimit.js';
import { createBillingRouter, createPaystackWebhookRouter } from './routes/billing.js';
import { createInvitationsRouter } from './routes/invitations.js';
import {
  createAudioPresetsRouter,
  createMediaStaticRouter,
  createMediaUploadRouter,
} from './routes/media.js';
import { createRsvpsRouter } from './routes/rsvps.js';
import { renderInviteHtml } from './services/ogRenderer.js';
import {
  createDbAdapter,
  createMediaAdapter,
  type DbAdapter,
  type MediaAdapter,
} from './storage/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveIndexHtmlPath(explicitClientDistDir?: string): {
  clientDistDir: string;
  indexHtmlPath: string;
} | null {
  const candidates = explicitClientDistDir
    ? [path.join(explicitClientDistDir, 'index.html')]
    : [
        path.join(DEFAULT_CLIENT_DIST_DIR, 'index.html'),
        path.resolve(process.cwd(), 'client', 'dist', 'index.html'),
        path.resolve(__dirname, '../../client/dist/index.html'),
      ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return {
        clientDistDir: path.dirname(candidate),
        indexHtmlPath: candidate,
      };
    }
  }

  return null;
}

export interface CreateAppOptions {
  dbPath?: string;
  uploadsDir?: string;
  clientDistDir?: string;
  serveStatic?: boolean;
  seedDemo?: boolean;
  publicBaseUrl?: string;
  rateLimitEnabled?: boolean;
  postgresUrl?: string;
  forceLocalMedia?: boolean;
}

export interface AppInstance {
  app: Express;
  db: DbAdapter;
  media: MediaAdapter;
  uploadsDir: string;
  ready: Promise<void>;
}

export function createApp(options: CreateAppOptions = {}): AppInstance {
  const { dbPath, uploadsDir } = resolveDataPaths({
    dbPath: options.dbPath,
    uploadsDir: options.uploadsDir,
  });

  const db = createDbAdapter({
    dbPath,
    explicitDbPath: options.dbPath !== undefined,
    postgresUrl: options.postgresUrl,
  });

  const media = createMediaAdapter(uploadsDir, {
    forceLocal: options.forceLocalMedia ?? options.uploadsDir !== undefined,
  });

  if (media.kind === 'local') {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  const ready = (async () => {
    await db.init();
    if (options.seedDemo !== false) {
      await seedDemoInvitation(db, media);
    }
  })();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Lightweight security headers compatible with media, audio, and iframe previews
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), interest-cohort=()',
    );
    next();
  });

  app.use(cors());

  // Paystack webhooks require the raw request body for HMAC-SHA512 signature verification
  app.use(
    '/api/webhooks',
    express.raw({ type: 'application/json', limit: '2mb' }),
    createPaystackWebhookRouter(db),
  );

  app.use(express.json({ limit: '2mb' }));

  const windowMs = parsePositiveIntEnv('RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000);
  const createLimiter = createRateLimiter({
    windowMs,
    max: parsePositiveIntEnv('RATE_LIMIT_CREATE_MAX', 10),
    keyPrefix: 'inv-create',
    message: 'Too many invitations created from this IP. Please try again later.',
    enabled: options.rateLimitEnabled,
  });
  const rsvpLimiter = createRateLimiter({
    windowMs,
    max: parsePositiveIntEnv('RATE_LIMIT_RSVP_MAX', 20),
    keyPrefix: 'rsvp-submit',
    message: 'Too many RSVP submissions from this IP. Please try again later.',
    enabled: options.rateLimitEnabled,
  });
  const uploadLimiter = createRateLimiter({
    windowMs,
    max: parsePositiveIntEnv('RATE_LIMIT_UPLOAD_MAX', 30),
    keyPrefix: 'media-upload',
    message: 'Too many uploads from this IP. Please try again later.',
    enabled: options.rateLimitEnabled,
  });

  app.get('/api/health', async (_req, res) => {
    const uptimeSec = Math.floor(process.uptime());
    try {
      await db.ping();
      res.status(200).json({
        status: 'ok',
        db: 'ok',
        storage: db.kind,
        media: media.kind,
        uptimeSec,
      });
    } catch {
      res.status(503).json({
        status: 'error',
        db: 'error',
        storage: db.kind,
        media: media.kind,
        uptimeSec,
      });
    }
  });

  app.use('/api/audio', createAudioPresetsRouter());
  app.use('/api/invitations', createInvitationsRouter(db, media, { createLimiter }));
  app.use(
    '/api/invitations',
    createBillingRouter(db, { publicBaseUrl: options.publicBaseUrl }),
  );
  app.use('/api/invitations', createMediaUploadRouter(db, media, { uploadLimiter }));
  app.use('/api/invitations', createRsvpsRouter(db, { rsvpLimiter }));
  app.use('/media', createMediaStaticRouter(uploadsDir));

  // Production static serving + dynamic OG meta injection for /invite/:slug
  const resolvedClient = resolveIndexHtmlPath(options.clientDistDir);

  if (resolvedClient) {
    const { clientDistDir, indexHtmlPath } = resolvedClient;

    app.get('/invite/:slug', async (req, res) => {
      const slug = String(req.params.slug ?? '').trim().toLowerCase();
      const invitation = await getPublicInvitationBySlug(db, slug);
      const rawHtml = fs.readFileSync(indexHtmlPath, 'utf8');
      const origin = resolvePublicBaseUrl(req, options.publicBaseUrl);
      const rendered = renderInviteHtml(rawHtml, invitation, origin);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(rendered);
    });

    if (options.serveStatic !== false) {
      app.use(express.static(clientDistDir));

      // SPA fallback for client routes
      app.use((req, res, next) => {
        if (
          req.method === 'GET' &&
          !req.path.startsWith('/api/') &&
          req.path !== '/api' &&
          !req.path.startsWith('/media/') &&
          req.path !== '/media'
        ) {
          res.sendFile(indexHtmlPath);
          return;
        }
        next();
      });
    }
  }

  // Centralized JSON error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      res.status(status).json({ error: err.message });
      return;
    }

    if (err instanceof Error) {
      if (
        err.message.startsWith('Unsupported image type') ||
        err.message.startsWith('Unsupported audio format')
      ) {
        res.status(400).json({ error: err.message });
        return;
      }

      const status = (err as { status?: number }).status;
      if (status && status >= 400 && status < 500) {
        res.status(status).json({ error: err.message });
        return;
      }
    }

    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, db, media, uploadsDir, ready };
}
