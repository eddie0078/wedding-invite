import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Root of the monorepo (/home/antigravity/wedding-invite) */
export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

export const DEMO_ASSETS_DIR = path.join(PROJECT_ROOT, 'server', 'assets', 'demo');
export const DEFAULT_CLIENT_DIST_DIR = path.join(PROJECT_ROOT, 'client', 'dist');

export function resolveDataPaths(options?: {
  dbPath?: string;
  uploadsDir?: string;
}): { dbPath: string; uploadsDir: string } {
  const defaultDataDir = path.join(PROJECT_ROOT, 'data');
  const dbPath = options?.dbPath ?? process.env.WEDDING_DB_PATH ?? path.join(defaultDataDir, 'wedding.db');

  let uploadsDir = options?.uploadsDir ?? process.env.WEDDING_UPLOADS_DIR;
  if (!uploadsDir) {
    uploadsDir = path.join(path.dirname(dbPath), 'uploads');
  }

  return { dbPath, uploadsDir };
}

export interface RequestOriginLike {
  protocol?: string;
  get(name: string): string | undefined;
}

/**
 * Resolves the absolute public origin (scheme + host, no trailing slash) for
 * Open Graph meta tags and share links. Prefers PUBLIC_BASE_URL when configured,
 * otherwise derives from Express `req.protocol` and `req.get('host')` (which
 * respect `app.set('trust proxy', 1)`).
 */
export function resolvePublicBaseUrl(
  req?: RequestOriginLike,
  explicitBaseUrl?: string,
): string {
  const configured = (explicitBaseUrl ?? process.env.PUBLIC_BASE_URL ?? '').trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  const protocol = req?.protocol || 'http';
  const host = req?.get('host') || 'localhost:3001';
  return `${protocol}://${host}`.replace(/\/+$/, '');
}

export interface PaystackConfig {
  secretKey: string;
  planCode: string;
  currency: string;
  amountMinor: number;
  displayPrice: string;
  billingEnabled: boolean;
  hasPaystackKey: boolean;
}

export function getPaystackConfig(): PaystackConfig {
  const secretKey = (process.env.PAYSTACK_SECRET_KEY ?? '').trim();
  const planCode = (process.env.PAYSTACK_PLAN_CODE ?? '').trim();
  const currency = (process.env.PAYSTACK_CURRENCY ?? 'GHS').trim() || 'GHS';
  const rawAmount = Number(process.env.PAYSTACK_AMOUNT_MINOR);
  const amountMinor = Number.isFinite(rawAmount) && rawAmount > 0 ? Math.round(rawAmount) : 30000;
  const displayPrice =
    (process.env.PAYSTACK_DISPLAY_PRICE ?? 'GHS 300 / mo ($20)').trim() || 'GHS 300 / mo ($20)';
  const hasPaystackKey = secretKey.length > 0;
  const billingEnforced = (process.env.BILLING_ENFORCED ?? '').trim().toLowerCase() === 'true';
  const billingEnabled = hasPaystackKey || billingEnforced;

  return {
    secretKey,
    planCode,
    currency,
    amountMinor,
    displayPrice,
    billingEnabled,
    hasPaystackKey,
  };
}

