import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createApp, type AppInstance } from '../server/dist/app.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

let instance: AppInstance | null = null;

async function ensureReady(): Promise<AppInstance> {
  if (!instance) {
    instance = createApp();
  }
  try {
    await instance.ready;
  } catch (err) {
    instance = null;
    throw err;
  }
  return instance;
}

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  try {
    const { app } = await ensureReady();
    await new Promise<void>((resolve, reject) => {
      res.on('finish', resolve);
      res.on('close', resolve);
      res.on('error', reject);
      app(req, res);
    });
  } catch (err) {
    console.error('[api/index] Unhandled error:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Server initialization failed',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
