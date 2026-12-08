import crypto from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { nanoid } from 'nanoid';
import { getInvitationRowBySlug, type InvitationRow } from '../db.js';
import type { DbAdapter } from '../storage/dbAdapter.js';

export function generateEditToken(): string {
  return nanoid(24);
}

export function hashEditToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function verifyEditToken(token: string, expectedHash: string): boolean {
  if (!token || !expectedHash) return false;
  const actualHash = hashEditToken(token);
  const actualBuf = Buffer.from(actualHash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function extractEditToken(req: Request): string | null {
  const headerToken = req.header('X-Edit-Token');
  if (headerToken && headerToken.trim().length > 0) {
    return headerToken.trim();
  }

  const authHeader = req.header('Authorization');
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match && match[1].trim().length > 0) {
      return match[1].trim();
    }
  }

  return null;
}

export function requireEditAuth(db: DbAdapter): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const slug = String(req.params.slug ?? '').trim().toLowerCase();
      if (!slug) {
        res.status(400).json({ error: 'Invitation slug is required' });
        return;
      }

      const row = await getInvitationRowBySlug(db, slug);
      if (!row) {
        res.status(404).json({ error: 'Invitation not found' });
        return;
      }

      const token = extractEditToken(req);
      if (!token || !verifyEditToken(token, row.edit_token_hash)) {
        res.status(401).json({ error: 'Invalid or missing edit token' });
        return;
      }

      res.locals.invitationRow = row as InvitationRow;
      next();
    } catch (err) {
      next(err);
    }
  };
}
