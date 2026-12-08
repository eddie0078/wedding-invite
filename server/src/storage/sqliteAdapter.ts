import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import type { InvitationRow, RsvpRow, SlideRow, SubscriptionRow } from '../db.js';
import type {
  CreateInvitationRowInput,
  DbAdapter,
  InsertRsvpRowInput,
  InsertSlideRowInput,
  RecordPaymentEventInput,
  ReorderSlideRowInput,
  UpdateInvitationRowInput,
  UpsertSubscriptionInput,
} from './dbAdapter.js';

const SQLITE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS invitations (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    edit_token_hash TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    partner1_name TEXT NOT NULL,
    partner2_name TEXT NOT NULL,
    monogram TEXT NOT NULL DEFAULT '',
    host_line TEXT NOT NULL DEFAULT '',
    tagline TEXT NOT NULL DEFAULT '',
    wedding_date TEXT NOT NULL DEFAULT '',
    wedding_time TEXT NOT NULL DEFAULT '',
    timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',
    venue_name TEXT NOT NULL DEFAULT '',
    venue_address TEXT NOT NULL DEFAULT '',
    venue_map_url TEXT NOT NULL DEFAULT '',
    schedule_json TEXT NOT NULL DEFAULT '[]',
    dress_code TEXT NOT NULL DEFAULT '',
    rsvp_deadline TEXT NOT NULL DEFAULT '',
    story_note TEXT NOT NULL DEFAULT '',
    theme_id TEXT NOT NULL DEFAULT 'ivory-gold',
    slide_duration_ms INTEGER NOT NULL DEFAULT 5500,
    transition_style TEXT NOT NULL DEFAULT 'crossfade',
    film_grain INTEGER NOT NULL DEFAULT 0,
    light_leak INTEGER NOT NULL DEFAULT 0,
    audio_mode TEXT NOT NULL DEFAULT 'preset',
    audio_preset_id TEXT DEFAULT 'piano-reverie',
    audio_file_path TEXT,
    audio_original_name TEXT,
    audio_start_sec REAL NOT NULL DEFAULT 0,
    audio_volume REAL NOT NULL DEFAULT 0.75,
    og_cover_slide_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS slides (
    id TEXT PRIMARY KEY,
    invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    image_full_path TEXT NOT NULL,
    image_thumb_path TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    focal_x REAL NOT NULL DEFAULT 0.5,
    focal_y REAL NOT NULL DEFAULT 0.5,
    caption TEXT NOT NULL DEFAULT '',
    date_label TEXT NOT NULL DEFAULT '',
    motion_preset TEXT NOT NULL DEFAULT 'auto',
    duration_ms INTEGER
  );

  CREATE INDEX IF NOT EXISTS idx_slides_invitation_order
    ON slides(invitation_id, sort_order);

  CREATE TABLE IF NOT EXISTS rsvps (
    id TEXT PRIMARY KEY,
    invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    guest_name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    attending TEXT NOT NULL,
    party_size INTEGER NOT NULL DEFAULT 1,
    dietary_notes TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_rsvps_invitation_created
    ON rsvps(invitation_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    invitation_id TEXT NOT NULL UNIQUE REFERENCES invitations(id) ON DELETE CASCADE,
    paystack_customer_code TEXT,
    paystack_subscription_code TEXT,
    paystack_plan_code TEXT,
    customer_email TEXT,
    last_reference TEXT,
    status TEXT NOT NULL DEFAULT 'free',
    current_period_end TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_subscriptions_code
    ON subscriptions(paystack_subscription_code);

  CREATE TABLE IF NOT EXISTS payment_events (
    reference TEXT PRIMARY KEY,
    invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    currency TEXT NOT NULL,
    channel TEXT,
    status TEXT NOT NULL,
    raw_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_payment_events_invitation
    ON payment_events(invitation_id, created_at DESC);
`;

export class SqliteDbAdapter implements DbAdapter {
  public readonly kind = 'sqlite' as const;
  private readonly dbPath: string;
  private db: Database.Database | null = null;
  private initPromise: Promise<void> | null = null;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  public init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.doInit().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    return this.initPromise;
  }

  private async doInit(): Promise<void> {
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    const mod = await import('better-sqlite3');
    const BetterSqlite3 = mod.default;
    const db = new BetterSqlite3(this.dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    db.exec(SQLITE_SCHEMA);
    this.db = db;
  }

  private async getDb(): Promise<Database.Database> {
    if (!this.db) {
      await this.init();
    }
    return this.db!;
  }

  public async ping(): Promise<void> {
    const db = await this.getDb();
    db.prepare('SELECT 1').get();
  }

  public async close(): Promise<void> {
    if (this.db && this.db.open) {
      this.db.close();
    }
    this.db = null;
  }

  public async getInvitationBySlug(slug: string): Promise<InvitationRow | undefined> {
    const db = await this.getDb();
    return db
      .prepare('SELECT * FROM invitations WHERE slug = ?')
      .get(slug) as InvitationRow | undefined;
  }

  public async getInvitationById(id: string): Promise<InvitationRow | undefined> {
    const db = await this.getDb();
    return db
      .prepare('SELECT * FROM invitations WHERE id = ?')
      .get(id) as InvitationRow | undefined;
  }

  public async createInvitation(data: CreateInvitationRowInput): Promise<void> {
    const db = await this.getDb();
    db.prepare(`
      INSERT INTO invitations (
        id, slug, edit_token_hash, status,
        partner1_name, partner2_name, monogram, host_line, tagline,
        wedding_date, wedding_time, timezone,
        venue_name, venue_address, venue_map_url,
        schedule_json, dress_code, rsvp_deadline, story_note,
        theme_id, slide_duration_ms, transition_style, film_grain, light_leak,
        audio_mode, audio_preset_id, audio_file_path, audio_original_name,
        audio_start_sec, audio_volume, og_cover_slide_id,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?
      )
    `).run(
      data.id,
      data.slug,
      data.editTokenHash,
      data.status,
      data.partner1Name,
      data.partner2Name,
      data.monogram,
      data.hostLine,
      data.tagline,
      data.weddingDate,
      data.weddingTime,
      data.timezone,
      data.venueName,
      data.venueAddress,
      data.venueMapUrl,
      data.scheduleJson,
      data.dressCode,
      data.rsvpDeadline,
      data.storyNote,
      data.themeId,
      data.slideDurationMs,
      data.transitionStyle,
      data.filmGrain,
      data.lightLeak,
      data.audioMode,
      data.audioPresetId,
      data.audioFilePath,
      data.audioOriginalName,
      data.audioStartSec,
      data.audioVolume,
      data.ogCoverSlideId,
      data.createdAt,
      data.updatedAt,
    );
  }

  public async updateInvitation(id: string, fields: UpdateInvitationRowInput): Promise<void> {
    const db = await this.getDb();
    const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
    if (entries.length === 0) return;

    const sets = entries.map(([col]) => `${col} = ?`);
    const values = entries.map(([, val]) => val);
    values.push(id);

    db.prepare(`UPDATE invitations SET ${sets.join(', ')} WHERE id = ?`).run(...values);
  }

  public async getSlidesByInvitationId(invitationId: string): Promise<SlideRow[]> {
    const db = await this.getDb();
    return db
      .prepare('SELECT * FROM slides WHERE invitation_id = ? ORDER BY sort_order ASC, id ASC')
      .all(invitationId) as SlideRow[];
  }

  public async getSlideById(slideId: string, invitationId: string): Promise<SlideRow | undefined> {
    const db = await this.getDb();
    return db
      .prepare('SELECT * FROM slides WHERE id = ? AND invitation_id = ?')
      .get(slideId, invitationId) as SlideRow | undefined;
  }

  public async countSlides(invitationId: string): Promise<number> {
    const db = await this.getDb();
    const row = db
      .prepare('SELECT COUNT(*) as cnt FROM slides WHERE invitation_id = ?')
      .get(invitationId) as { cnt: number };
    return Number(row.cnt);
  }

  public async getMaxSlideSortOrder(invitationId: string): Promise<number> {
    const db = await this.getDb();
    const row = db
      .prepare('SELECT COALESCE(MAX(sort_order), -1) as maxOrder FROM slides WHERE invitation_id = ?')
      .get(invitationId) as { maxOrder: number };
    return Number(row.maxOrder);
  }

  public async insertSlidesAndSetOgCover(
    invitationId: string,
    slides: InsertSlideRowInput[],
    ogCoverSlideId: string | null,
    updatedAt: string,
  ): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(() => {
      const stmt = db.prepare(`
        INSERT INTO slides (
          id, invitation_id, sort_order,
          image_full_path, image_thumb_path, width, height,
          focal_x, focal_y, caption, date_label, motion_preset, duration_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const s of slides) {
        stmt.run(
          s.id,
          s.invitationId,
          s.sortOrder,
          s.imageFullPath,
          s.imageThumbPath,
          s.width,
          s.height,
          s.focalX,
          s.focalY,
          s.caption,
          s.dateLabel,
          s.motionPreset,
          s.durationMs,
        );
      }

      db.prepare('UPDATE invitations SET og_cover_slide_id = ?, updated_at = ? WHERE id = ?').run(
        ogCoverSlideId,
        updatedAt,
        invitationId,
      );
    });
    tx();
  }

  public async reorderSlides(
    invitationId: string,
    items: ReorderSlideRowInput[],
    updatedAt: string,
  ): Promise<void> {
    const db = await this.getDb();
    const tx = db.transaction(() => {
      for (const item of items) {
        const sets: string[] = ['sort_order = ?'];
        const vals: unknown[] = [item.sortOrder];

        if (item.focalX !== undefined) {
          sets.push('focal_x = ?');
          vals.push(item.focalX);
        }
        if (item.focalY !== undefined) {
          sets.push('focal_y = ?');
          vals.push(item.focalY);
        }
        if (item.caption !== undefined) {
          sets.push('caption = ?');
          vals.push(item.caption);
        }
        if (item.dateLabel !== undefined) {
          sets.push('date_label = ?');
          vals.push(item.dateLabel);
        }
        if (item.motionPreset !== undefined) {
          sets.push('motion_preset = ?');
          vals.push(item.motionPreset);
        }
        if (item.durationMs !== undefined) {
          sets.push('duration_ms = ?');
          vals.push(item.durationMs);
        }

        vals.push(item.id, invitationId);
        db.prepare(`UPDATE slides SET ${sets.join(', ')} WHERE id = ? AND invitation_id = ?`).run(
          ...vals,
        );
      }

      db.prepare('UPDATE invitations SET updated_at = ? WHERE id = ?').run(updatedAt, invitationId);
    });
    tx();
  }

  public async deleteSlideAndReindex(
    invitationId: string,
    slideId: string,
    currentOgCoverSlideId: string | null,
    updatedAt: string,
  ): Promise<SlideRow | undefined> {
    const db = await this.getDb();
    const slideRow = db
      .prepare('SELECT * FROM slides WHERE id = ? AND invitation_id = ?')
      .get(slideId, invitationId) as SlideRow | undefined;

    if (!slideRow) {
      return undefined;
    }

    const tx = db.transaction(() => {
      db.prepare('DELETE FROM slides WHERE id = ? AND invitation_id = ?').run(slideId, invitationId);

      const remaining = db
        .prepare('SELECT id FROM slides WHERE invitation_id = ? ORDER BY sort_order ASC, id ASC')
        .all(invitationId) as Array<{ id: string }>;

      const updateOrder = db.prepare('UPDATE slides SET sort_order = ? WHERE id = ?');
      remaining.forEach((s, idx) => {
        updateOrder.run(idx, s.id);
      });

      const nextOgCover =
        currentOgCoverSlideId === slideId ? (remaining[0]?.id ?? null) : currentOgCoverSlideId;
      db.prepare('UPDATE invitations SET og_cover_slide_id = ?, updated_at = ? WHERE id = ?').run(
        nextOgCover,
        updatedAt,
        invitationId,
      );
    });
    tx();

    return slideRow;
  }

  public async getRsvpsByInvitationId(invitationId: string): Promise<RsvpRow[]> {
    const db = await this.getDb();
    return db
      .prepare('SELECT * FROM rsvps WHERE invitation_id = ? ORDER BY created_at DESC')
      .all(invitationId) as RsvpRow[];
  }

  public async countRsvps(invitationId: string): Promise<number> {
    const db = await this.getDb();
    const row = db
      .prepare('SELECT COUNT(*) as cnt FROM rsvps WHERE invitation_id = ?')
      .get(invitationId) as { cnt: number };
    return Number(row.cnt);
  }

  public async createRsvp(data: InsertRsvpRowInput): Promise<RsvpRow> {
    const db = await this.getDb();
    db.prepare(`
      INSERT INTO rsvps (
        id, invitation_id, guest_name, email, attending, party_size, dietary_notes, message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.id,
      data.invitationId,
      data.guestName,
      data.email,
      data.attending,
      data.partySize,
      data.dietaryNotes,
      data.message,
      data.createdAt,
    );

    return db.prepare('SELECT * FROM rsvps WHERE id = ?').get(data.id) as RsvpRow;
  }

  public async getSubscriptionByInvitationId(
    invitationId: string,
  ): Promise<SubscriptionRow | undefined> {
    const db = await this.getDb();
    return db
      .prepare('SELECT * FROM subscriptions WHERE invitation_id = ?')
      .get(invitationId) as SubscriptionRow | undefined;
  }

  public async getSubscriptionByCode(
    subscriptionCode: string,
  ): Promise<SubscriptionRow | undefined> {
    const db = await this.getDb();
    return db
      .prepare('SELECT * FROM subscriptions WHERE paystack_subscription_code = ?')
      .get(subscriptionCode) as SubscriptionRow | undefined;
  }

  public async upsertSubscription(data: UpsertSubscriptionInput): Promise<SubscriptionRow> {
    const db = await this.getDb();
    db.prepare(`
      INSERT INTO subscriptions (
        id, invitation_id, paystack_customer_code, paystack_subscription_code,
        paystack_plan_code, customer_email, last_reference, status,
        current_period_end, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(invitation_id) DO UPDATE SET
        paystack_customer_code = COALESCE(excluded.paystack_customer_code, subscriptions.paystack_customer_code),
        paystack_subscription_code = COALESCE(excluded.paystack_subscription_code, subscriptions.paystack_subscription_code),
        paystack_plan_code = COALESCE(excluded.paystack_plan_code, subscriptions.paystack_plan_code),
        customer_email = COALESCE(excluded.customer_email, subscriptions.customer_email),
        last_reference = COALESCE(excluded.last_reference, subscriptions.last_reference),
        status = excluded.status,
        current_period_end = COALESCE(excluded.current_period_end, subscriptions.current_period_end),
        updated_at = excluded.updated_at
    `).run(
      data.id,
      data.invitationId,
      data.paystackCustomerCode ?? null,
      data.paystackSubscriptionCode ?? null,
      data.paystackPlanCode ?? null,
      data.customerEmail ?? null,
      data.lastReference ?? null,
      data.status,
      data.currentPeriodEnd ?? null,
      data.createdAt,
      data.updatedAt,
    );

    return db
      .prepare('SELECT * FROM subscriptions WHERE invitation_id = ?')
      .get(data.invitationId) as SubscriptionRow;
  }

  public async recordPaymentEvent(data: RecordPaymentEventInput): Promise<void> {
    const db = await this.getDb();
    db.prepare(`
      INSERT INTO payment_events (
        reference, invitation_id, amount, currency, channel, status, raw_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(reference) DO UPDATE SET
        channel = COALESCE(excluded.channel, payment_events.channel),
        status = excluded.status,
        raw_json = excluded.raw_json
    `).run(
      data.reference,
      data.invitationId,
      data.amount,
      data.currency,
      data.channel ?? null,
      data.status,
      data.rawJson,
      data.createdAt,
    );
  }

  public async seedDemoData(
    invitation: CreateInvitationRowInput,
    slides: InsertSlideRowInput[],
    rsvps: InsertRsvpRowInput[],
  ): Promise<boolean> {
    const db = await this.getDb();
    const tx = db.transaction((): boolean => {
      const result = db
        .prepare(`
          INSERT OR IGNORE INTO invitations (
            id, slug, edit_token_hash, status,
            partner1_name, partner2_name, monogram, host_line, tagline,
            wedding_date, wedding_time, timezone,
            venue_name, venue_address, venue_map_url,
            schedule_json, dress_code, rsvp_deadline, story_note,
            theme_id, slide_duration_ms, transition_style, film_grain, light_leak,
            audio_mode, audio_preset_id, audio_file_path, audio_original_name,
            audio_start_sec, audio_volume, og_cover_slide_id,
            created_at, updated_at
          ) VALUES (
            ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?
          )
        `)
        .run(
          invitation.id,
          invitation.slug,
          invitation.editTokenHash,
          invitation.status,
          invitation.partner1Name,
          invitation.partner2Name,
          invitation.monogram,
          invitation.hostLine,
          invitation.tagline,
          invitation.weddingDate,
          invitation.weddingTime,
          invitation.timezone,
          invitation.venueName,
          invitation.venueAddress,
          invitation.venueMapUrl,
          invitation.scheduleJson,
          invitation.dressCode,
          invitation.rsvpDeadline,
          invitation.storyNote,
          invitation.themeId,
          invitation.slideDurationMs,
          invitation.transitionStyle,
          invitation.filmGrain,
          invitation.lightLeak,
          invitation.audioMode,
          invitation.audioPresetId,
          invitation.audioFilePath,
          invitation.audioOriginalName,
          invitation.audioStartSec,
          invitation.audioVolume,
          invitation.ogCoverSlideId,
          invitation.createdAt,
          invitation.updatedAt,
        );

      if (result.changes === 0) {
        return false;
      }

      const insertSlide = db.prepare(`
        INSERT INTO slides (
          id, invitation_id, sort_order,
          image_full_path, image_thumb_path, width, height,
          focal_x, focal_y, caption, date_label, motion_preset, duration_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const s of slides) {
        insertSlide.run(
          s.id,
          s.invitationId,
          s.sortOrder,
          s.imageFullPath,
          s.imageThumbPath,
          s.width,
          s.height,
          s.focalX,
          s.focalY,
          s.caption,
          s.dateLabel,
          s.motionPreset,
          s.durationMs,
        );
      }

      const insertRsvp = db.prepare(`
        INSERT INTO rsvps (
          id, invitation_id, guest_name, email, attending, party_size, dietary_notes, message, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const r of rsvps) {
        insertRsvp.run(
          r.id,
          r.invitationId,
          r.guestName,
          r.email,
          r.attending,
          r.partySize,
          r.dietaryNotes,
          r.message,
          r.createdAt,
        );
      }

      return true;
    });

    return tx();
  }
}
