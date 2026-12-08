import { Pool, type PoolConfig } from 'pg';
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

const POSTGRES_SCHEMA = `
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
    audio_start_sec DOUBLE PRECISION NOT NULL DEFAULT 0,
    audio_volume DOUBLE PRECISION NOT NULL DEFAULT 0.75,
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
    focal_x DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    focal_y DOUBLE PRECISION NOT NULL DEFAULT 0.5,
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

const ALLOWED_INVITATION_UPDATE_COLUMNS = new Set<string>([
  'slug',
  'status',
  'partner1_name',
  'partner2_name',
  'monogram',
  'host_line',
  'tagline',
  'wedding_date',
  'wedding_time',
  'timezone',
  'venue_name',
  'venue_address',
  'venue_map_url',
  'schedule_json',
  'dress_code',
  'rsvp_deadline',
  'story_note',
  'theme_id',
  'slide_duration_ms',
  'transition_style',
  'film_grain',
  'light_leak',
  'audio_mode',
  'audio_preset_id',
  'audio_file_path',
  'audio_original_name',
  'audio_start_sec',
  'audio_volume',
  'og_cover_slide_id',
  'updated_at',
]);

function shouldUseSsl(connectionString: string): boolean {
  if (/sslmode=disable/i.test(connectionString)) {
    return false;
  }
  try {
    const parsed = new URL(connectionString);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
      return /sslmode=(require|verify-ca|verify-full)/i.test(connectionString);
    }
  } catch {
    // Default to SSL for non-standard remote connection strings
  }
  return true;
}

export class PostgresDbAdapter implements DbAdapter {
  public readonly kind = 'postgres' as const;
  private readonly pool: Pool;
  private initPromise: Promise<void> | null = null;

  constructor(connectionString: string) {
    const config: PoolConfig = {
      connectionString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    };
    if (shouldUseSsl(connectionString)) {
      config.ssl = { rejectUnauthorized: false };
    }
    this.pool = new Pool(config);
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
    await this.pool.query(POSTGRES_SCHEMA);
  }

  private async ensureInit(): Promise<void> {
    if (!this.initPromise) {
      await this.init();
    } else {
      await this.initPromise;
    }
  }

  public async ping(): Promise<void> {
    await this.ensureInit();
    await this.pool.query('SELECT 1');
  }

  public async close(): Promise<void> {
    await this.pool.end();
  }

  public async getInvitationBySlug(slug: string): Promise<InvitationRow | undefined> {
    await this.ensureInit();
    const res = await this.pool.query<InvitationRow>(
      'SELECT * FROM invitations WHERE slug = $1',
      [slug],
    );
    return res.rows[0];
  }

  public async getInvitationById(id: string): Promise<InvitationRow | undefined> {
    await this.ensureInit();
    const res = await this.pool.query<InvitationRow>(
      'SELECT * FROM invitations WHERE id = $1',
      [id],
    );
    return res.rows[0];
  }

  public async createInvitation(data: CreateInvitationRowInput): Promise<void> {
    await this.ensureInit();
    await this.pool.query(
      `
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
        $1, $2, $3, $4,
        $5, $6, $7, $8, $9,
        $10, $11, $12,
        $13, $14, $15,
        $16, $17, $18, $19,
        $20, $21, $22, $23, $24,
        $25, $26, $27, $28,
        $29, $30, $31,
        $32, $33
      )
      `,
      [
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
      ],
    );
  }

  public async updateInvitation(id: string, fields: UpdateInvitationRowInput): Promise<void> {
    await this.ensureInit();
    const entries = Object.entries(fields).filter(
      ([col, value]) => value !== undefined && ALLOWED_INVITATION_UPDATE_COLUMNS.has(col),
    );
    if (entries.length === 0) return;

    const sets = entries.map(([col], idx) => `${col} = $${idx + 1}`);
    const values = entries.map(([, val]) => val);
    values.push(id);

    await this.pool.query(
      `UPDATE invitations SET ${sets.join(', ')} WHERE id = $${values.length}`,
      values,
    );
  }

  public async getSlidesByInvitationId(invitationId: string): Promise<SlideRow[]> {
    await this.ensureInit();
    const res = await this.pool.query<SlideRow>(
      'SELECT * FROM slides WHERE invitation_id = $1 ORDER BY sort_order ASC, id ASC',
      [invitationId],
    );
    return res.rows;
  }

  public async getSlideById(slideId: string, invitationId: string): Promise<SlideRow | undefined> {
    await this.ensureInit();
    const res = await this.pool.query<SlideRow>(
      'SELECT * FROM slides WHERE id = $1 AND invitation_id = $2',
      [slideId, invitationId],
    );
    return res.rows[0];
  }

  public async countSlides(invitationId: string): Promise<number> {
    await this.ensureInit();
    const res = await this.pool.query<{ cnt: string }>(
      'SELECT COUNT(*) AS cnt FROM slides WHERE invitation_id = $1',
      [invitationId],
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }

  public async getMaxSlideSortOrder(invitationId: string): Promise<number> {
    await this.ensureInit();
    const res = await this.pool.query<{ max_order: string }>(
      'SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM slides WHERE invitation_id = $1',
      [invitationId],
    );
    return Number(res.rows[0]?.max_order ?? -1);
  }

  public async insertSlidesAndSetOgCover(
    invitationId: string,
    slides: InsertSlideRowInput[],
    ogCoverSlideId: string | null,
    updatedAt: string,
  ): Promise<void> {
    await this.ensureInit();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const s of slides) {
        await client.query(
          `
          INSERT INTO slides (
            id, invitation_id, sort_order,
            image_full_path, image_thumb_path, width, height,
            focal_x, focal_y, caption, date_label, motion_preset, duration_ms
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
          `,
          [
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
          ],
        );
      }

      await client.query(
        'UPDATE invitations SET og_cover_slide_id = $1, updated_at = $2 WHERE id = $3',
        [ogCoverSlideId, updatedAt, invitationId],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async reorderSlides(
    invitationId: string,
    items: ReorderSlideRowInput[],
    updatedAt: string,
  ): Promise<void> {
    await this.ensureInit();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      for (const item of items) {
        const sets: string[] = [];
        const vals: unknown[] = [];
        const pushSet = (col: string, val: unknown) => {
          vals.push(val);
          sets.push(`${col} = $${vals.length}`);
        };

        pushSet('sort_order', item.sortOrder);
        if (item.focalX !== undefined) pushSet('focal_x', item.focalX);
        if (item.focalY !== undefined) pushSet('focal_y', item.focalY);
        if (item.caption !== undefined) pushSet('caption', item.caption);
        if (item.dateLabel !== undefined) pushSet('date_label', item.dateLabel);
        if (item.motionPreset !== undefined) pushSet('motion_preset', item.motionPreset);
        if (item.durationMs !== undefined) pushSet('duration_ms', item.durationMs);

        vals.push(item.id, invitationId);
        const idIdx = vals.length - 1;
        const invIdx = vals.length;
        await client.query(
          `UPDATE slides SET ${sets.join(', ')} WHERE id = $${idIdx} AND invitation_id = $${invIdx}`,
          vals,
        );
      }

      await client.query('UPDATE invitations SET updated_at = $1 WHERE id = $2', [
        updatedAt,
        invitationId,
      ]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async deleteSlideAndReindex(
    invitationId: string,
    slideId: string,
    currentOgCoverSlideId: string | null,
    updatedAt: string,
  ): Promise<SlideRow | undefined> {
    await this.ensureInit();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query<SlideRow>(
        'SELECT * FROM slides WHERE id = $1 AND invitation_id = $2',
        [slideId, invitationId],
      );
      const slideRow = existing.rows[0];
      if (!slideRow) {
        await client.query('ROLLBACK');
        return undefined;
      }

      await client.query('DELETE FROM slides WHERE id = $1 AND invitation_id = $2', [
        slideId,
        invitationId,
      ]);

      const remainingRes = await client.query<{ id: string }>(
        'SELECT id FROM slides WHERE invitation_id = $1 ORDER BY sort_order ASC, id ASC',
        [invitationId],
      );
      const remaining = remainingRes.rows;

      for (let idx = 0; idx < remaining.length; idx++) {
        await client.query('UPDATE slides SET sort_order = $1 WHERE id = $2', [
          idx,
          remaining[idx].id,
        ]);
      }

      const nextOgCover =
        currentOgCoverSlideId === slideId ? (remaining[0]?.id ?? null) : currentOgCoverSlideId;
      await client.query(
        'UPDATE invitations SET og_cover_slide_id = $1, updated_at = $2 WHERE id = $3',
        [nextOgCover, updatedAt, invitationId],
      );

      await client.query('COMMIT');
      return slideRow;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  public async getRsvpsByInvitationId(invitationId: string): Promise<RsvpRow[]> {
    await this.ensureInit();
    const res = await this.pool.query<RsvpRow>(
      'SELECT * FROM rsvps WHERE invitation_id = $1 ORDER BY created_at DESC',
      [invitationId],
    );
    return res.rows;
  }

  public async countRsvps(invitationId: string): Promise<number> {
    await this.ensureInit();
    const res = await this.pool.query<{ cnt: string }>(
      'SELECT COUNT(*) AS cnt FROM rsvps WHERE invitation_id = $1',
      [invitationId],
    );
    return Number(res.rows[0]?.cnt ?? 0);
  }

  public async createRsvp(data: InsertRsvpRowInput): Promise<RsvpRow> {
    await this.ensureInit();
    const res = await this.pool.query<RsvpRow>(
      `
      INSERT INTO rsvps (
        id, invitation_id, guest_name, email, attending, party_size, dietary_notes, message, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
      `,
      [
        data.id,
        data.invitationId,
        data.guestName,
        data.email,
        data.attending,
        data.partySize,
        data.dietaryNotes,
        data.message,
        data.createdAt,
      ],
    );
    return res.rows[0];
  }

  public async getSubscriptionByInvitationId(
    invitationId: string,
  ): Promise<SubscriptionRow | undefined> {
    await this.ensureInit();
    const res = await this.pool.query<SubscriptionRow>(
      'SELECT * FROM subscriptions WHERE invitation_id = $1',
      [invitationId],
    );
    return res.rows[0];
  }

  public async getSubscriptionByCode(
    subscriptionCode: string,
  ): Promise<SubscriptionRow | undefined> {
    await this.ensureInit();
    const res = await this.pool.query<SubscriptionRow>(
      'SELECT * FROM subscriptions WHERE paystack_subscription_code = $1',
      [subscriptionCode],
    );
    return res.rows[0];
  }

  public async upsertSubscription(data: UpsertSubscriptionInput): Promise<SubscriptionRow> {
    await this.ensureInit();
    const res = await this.pool.query<SubscriptionRow>(
      `
      INSERT INTO subscriptions (
        id, invitation_id, paystack_customer_code, paystack_subscription_code,
        paystack_plan_code, customer_email, last_reference, status,
        current_period_end, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (invitation_id) DO UPDATE SET
        paystack_customer_code = COALESCE(EXCLUDED.paystack_customer_code, subscriptions.paystack_customer_code),
        paystack_subscription_code = COALESCE(EXCLUDED.paystack_subscription_code, subscriptions.paystack_subscription_code),
        paystack_plan_code = COALESCE(EXCLUDED.paystack_plan_code, subscriptions.paystack_plan_code),
        customer_email = COALESCE(EXCLUDED.customer_email, subscriptions.customer_email),
        last_reference = COALESCE(EXCLUDED.last_reference, subscriptions.last_reference),
        status = EXCLUDED.status,
        current_period_end = COALESCE(EXCLUDED.current_period_end, subscriptions.current_period_end),
        updated_at = EXCLUDED.updated_at
      RETURNING *
      `,
      [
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
      ],
    );
    return res.rows[0];
  }

  public async recordPaymentEvent(data: RecordPaymentEventInput): Promise<void> {
    await this.ensureInit();
    await this.pool.query(
      `
      INSERT INTO payment_events (
        reference, invitation_id, amount, currency, channel, status, raw_json, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT (reference) DO UPDATE SET
        channel = COALESCE(EXCLUDED.channel, payment_events.channel),
        status = EXCLUDED.status,
        raw_json = EXCLUDED.raw_json
      `,
      [
        data.reference,
        data.invitationId,
        data.amount,
        data.currency,
        data.channel ?? null,
        data.status,
        data.rawJson,
        data.createdAt,
      ],
    );
  }

  public async seedDemoData(
    invitation: CreateInvitationRowInput,
    slides: InsertSlideRowInput[],
    rsvps: InsertRsvpRowInput[],
  ): Promise<boolean> {
    await this.ensureInit();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const invRes = await client.query(
        `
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
          $1, $2, $3, $4,
          $5, $6, $7, $8, $9,
          $10, $11, $12,
          $13, $14, $15,
          $16, $17, $18, $19,
          $20, $21, $22, $23, $24,
          $25, $26, $27, $28,
          $29, $30, $31,
          $32, $33
        )
        ON CONFLICT (slug) DO NOTHING
        `,
        [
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
        ],
      );

      if ((invRes.rowCount ?? 0) === 0) {
        await client.query('COMMIT');
        return false;
      }

      for (const s of slides) {
        await client.query(
          `
          INSERT INTO slides (
            id, invitation_id, sort_order,
            image_full_path, image_thumb_path, width, height,
            focal_x, focal_y, caption, date_label, motion_preset, duration_ms
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
          ON CONFLICT (id) DO NOTHING
          `,
          [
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
          ],
        );
      }

      for (const r of rsvps) {
        await client.query(
          `
          INSERT INTO rsvps (
            id, invitation_id, guest_name, email, attending, party_size, dietary_notes, message, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
          ON CONFLICT (id) DO NOTHING
          `,
          [
            r.id,
            r.invitationId,
            r.guestName,
            r.email,
            r.attending,
            r.partySize,
            r.dietaryNotes,
            r.message,
            r.createdAt,
          ],
        );
      }

      await client.query('COMMIT');
      return true;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
