import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  AudioPresetsResponse,
  CreateInvitationResponse,
  ManageInvitation,
  PublicInvitation,
  SlugAvailabilityResponse,
  SubmitRsvpResponse,
  UploadAudioResponse,
  UploadSlidesResponse,
} from '@wedding/shared';
import { createApp, type AppInstance } from '../src/app.js';

function createMinimalWavBuffer(durationMs = 200): Buffer {
  const sampleRate = 8000;
  const numSamples = Math.floor((sampleRate * durationMs) / 1000);
  const dataSize = numSamples * 2; // 16-bit mono
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  return buf;
}

describe('Wedding Invitation Backend API', () => {
  let tmpDir: string;
  let instance: AppInstance;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wedding-api-test-'));
    const dbPath = path.join(tmpDir, 'wedding.db');
    const uploadsDir = path.join(tmpDir, 'uploads');
    const mockClientDist = path.join(tmpDir, 'client-dist');

    fs.mkdirSync(mockClientDist, { recursive: true });
    fs.writeFileSync(
      path.join(mockClientDist, 'index.html'),
      '<!doctype html><html><head><title>Wedding App</title></head><body><div id="root"></div></body></html>',
      'utf8',
    );

    instance = createApp({
      dbPath,
      uploadsDir,
      clientDistDir: mockClientDist,
      seedDemo: true,
    });
    await instance.ready;

    await new Promise<void>((resolve) => {
      server = instance.app.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    instance.db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('auto-seeds the published demo-elena-marcus invitation with 5 WebP slides and 3 RSVPs', async () => {
    const res = await fetch(`${baseUrl}/api/invitations/demo-elena-marcus`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as PublicInvitation & Record<string, unknown>;

    expect(data.slug).toBe('demo-elena-marcus');
    expect(data.status).toBe('published');
    expect(data.partner1Name).toBe('Elena');
    expect(data.partner2Name).toBe('Marcus');
    expect(data.themeId).toBe('ivory-gold');
    expect(data.audioMode).toBe('preset');
    expect(data.audioPresetId).toBe('piano-reverie');
    expect(data.audioUrl).toBe('/audio/piano-reverie.wav');
    expect(data.schedule).toHaveLength(3);
    expect(data.slides).toHaveLength(5);

    // Must never leak edit_token_hash or RSVP PII
    expect(data).not.toHaveProperty('edit_token_hash');
    expect(data).not.toHaveProperty('editToken');
    expect(data).not.toHaveProperty('rsvps');

    // Verify first demo slide image is served as WebP with immutable cache header
    const imgRes = await fetch(`${baseUrl}${data.slides[0].imageFullUrl}`);
    expect(imgRes.status).toBe(200);
    expect(imgRes.headers.get('content-type')).toContain('image/webp');
    expect(imgRes.headers.get('cache-control')).toContain('immutable');

    // Verify 3 seeded RSVPs exist in SQLite
    const rsvpCount = instance.db
      .prepare('SELECT COUNT(*) as cnt FROM rsvps WHERE invitation_id = ?')
      .get(data.id) as { cnt: number };
    expect(rsvpCount.cnt).toBe(3);
  });

  it('returns 200 with DB health status and security headers on GET /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as { status: string; db: string; uptimeSec: number };
    expect(data.status).toBe('ok');
    expect(data.db).toBe('ok');
    expect(typeof data.uptimeSec).toBe('number');
    expect(data.uptimeSec).toBeGreaterThanOrEqual(0);

    // Lightweight security headers
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('permissions-policy')).toContain('camera=()');
    expect(res.headers.get('x-powered-by')).toBeNull();
  });

  it('injects dynamic Open Graph meta tags with absolute og:url and og:image on /invite/:slug', async () => {
    // 1. Derived from request protocol + host (respecting trust proxy X-Forwarded-Proto)
    const res = await fetch(`${baseUrl}/invite/demo-elena-marcus`, {
      headers: { 'X-Forwarded-Proto': 'https' },
    });
    expect(res.status).toBe(200);
    const html = await res.text();
    const expectedHost = new URL(baseUrl).host;
    expect(html).toContain('property="og:title" content="Elena &amp; Marcus');
    expect(html).toContain('property="og:description"');
    expect(html).toContain(
      `property="og:url" content="https://${expectedHost}/invite/demo-elena-marcus"`,
    );
    expect(html).toMatch(
      new RegExp(
        `property="og:image" content="https://${expectedHost.replace('.', '\\.')}/media/[^"]+-full\\.webp"`,
      ),
    );

    // 2. Uses PUBLIC_BASE_URL when configured (stripping trailing slashes)
    const prevPublicBaseUrl = process.env.PUBLIC_BASE_URL;
    process.env.PUBLIC_BASE_URL = 'https://invites.example.com/';
    try {
      const envRes = await fetch(`${baseUrl}/invite/demo-elena-marcus`);
      expect(envRes.status).toBe(200);
      const envHtml = await envRes.text();
      expect(envHtml).toContain(
        'property="og:url" content="https://invites.example.com/invite/demo-elena-marcus"',
      );
      expect(envHtml).toMatch(
        /property="og:image" content="https:\/\/invites\.example\.com\/media\/[^"]+-full\.webp"/,
      );
    } finally {
      if (prevPublicBaseUrl === undefined) {
        delete process.env.PUBLIC_BASE_URL;
      } else {
        process.env.PUBLIC_BASE_URL = prevPublicBaseUrl;
      }
    }
  });

  it('checks slug availability correctly', async () => {
    const takenRes = await fetch(`${baseUrl}/api/invitations/check-slug?slug=demo-elena-marcus`);
    expect(takenRes.status).toBe(200);
    const taken = (await takenRes.json()) as SlugAvailabilityResponse;
    expect(taken).toEqual({ slug: 'demo-elena-marcus', available: false });

    const freeRes = await fetch(`${baseUrl}/api/invitations/check-slug?slug=aria-noah-2027`);
    expect(freeRes.status).toBe(200);
    const free = (await freeRes.json()) as SlugAvailabilityResponse;
    expect(free).toEqual({ slug: 'aria-noah-2027', available: true });

    const invalidRes = await fetch(`${baseUrl}/api/invitations/check-slug?slug=ab`);
    const invalid = (await invalidRes.json()) as SlugAvailabilityResponse;
    expect(invalid.available).toBe(false);
  });

  it('lists built-in curated audio presets', async () => {
    const res = await fetch(`${baseUrl}/api/audio/presets`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as AudioPresetsResponse;
    expect(data.presets.length).toBe(4);
    expect(data.presets.map((p) => p.id)).toContain('piano-reverie');
  });

  it('supports full invitation lifecycle: create, auth enforcement, photos, reorder/delete, audio+Range, RSVP, and .ics', async () => {
    // 1. Create invitation
    const createRes = await fetch(`${baseUrl}/api/invitations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partner1Name: 'Aria',
        partner2Name: 'Noah',
        weddingDate: '2027-06-19',
        weddingTime: '17:00',
        venueName: 'Conservatory of Flowers',
        venueAddress: '100 John F Kennedy Dr, San Francisco, CA',
        themeId: 'botanical-garden',
        slug: 'aria-and-noah',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as CreateInvitationResponse;
    expect(created.slug).toBe('aria-and-noah');
    expect(created.editToken).toHaveLength(24);
    expect(created.shareUrl).toBe('/invite/aria-and-noah');
    expect(created.editUrl).toBe(`/studio/aria-and-noah?token=${created.editToken}`);
    expect(created.invitation.themeId).toBe('botanical-garden');

    const { slug, editToken } = created;

    // 2. Auth enforcement (401 on missing or wrong token)
    const noAuthRes = await fetch(`${baseUrl}/api/invitations/${slug}/manage`);
    expect(noAuthRes.status).toBe(401);

    const badAuthRes = await fetch(`${baseUrl}/api/invitations/${slug}/manage`, {
      headers: { 'X-Edit-Token': 'wrong-token-123456789012' },
    });
    expect(badAuthRes.status).toBe(401);

    // Works with Authorization: Bearer <token>
    const bearerRes = await fetch(`${baseUrl}/api/invitations/${slug}/manage`, {
      headers: { Authorization: `Bearer ${editToken}` },
    });
    expect(bearerRes.status).toBe(200);

    // 3. PATCH invitation details & publish
    const patchRes = await fetch(`${baseUrl}/api/invitations/${slug}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Edit-Token': editToken,
      },
      body: JSON.stringify({
        status: 'published',
        dressCode: 'Garden Formal',
        tagline: 'Under the glass dome',
      }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as ManageInvitation;
    expect(patched.status).toBe('published');
    expect(patched.dressCode).toBe('Garden Formal');

    // 4. Upload 2 photos -> sharp WebP conversion
    const img1Buf = await sharp({
      create: { width: 2400, height: 1600, channels: 3, background: { r: 210, g: 180, b: 140 } },
    })
      .jpeg()
      .toBuffer();
    const img2Buf = await sharp({
      create: { width: 1000, height: 1500, channels: 3, background: { r: 120, g: 150, b: 130 } },
    })
      .png()
      .toBuffer();

    const photoForm = new FormData();
    photoForm.append('photos', new Blob([img1Buf], { type: 'image/jpeg' }), 'first.jpg');
    photoForm.append('photos', new Blob([img2Buf], { type: 'image/png' }), 'second.png');

    const uploadSlidesRes = await fetch(`${baseUrl}/api/invitations/${slug}/slides`, {
      method: 'POST',
      headers: { 'X-Edit-Token': editToken },
      body: photoForm,
    });
    expect(uploadSlidesRes.status).toBe(201);
    const uploadedSlides = (await uploadSlidesRes.json()) as UploadSlidesResponse;
    expect(uploadedSlides.slides).toHaveLength(2);
    // First image was 2400x1600 -> resized to <= 1920x1280
    expect(uploadedSlides.slides[0].width).toBe(1920);
    expect(uploadedSlides.slides[0].height).toBe(1280);
    expect(uploadedSlides.slides[0].imageFullUrl).toMatch(/-full\.webp$/);
    expect(uploadedSlides.slides[0].imageThumbUrl).toMatch(/-thumb\.webp$/);

    // 5. Reorder slides & update captions/focal points
    const [s0, s1] = uploadedSlides.slides;
    const reorderRes = await fetch(`${baseUrl}/api/invitations/${slug}/slides/reorder`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Edit-Token': editToken,
      },
      body: JSON.stringify({
        slides: [
          {
            id: s1.id,
            sortOrder: 0,
            caption: 'Morning in the garden',
            dateLabel: 'May 2026',
            focalX: 0.4,
            focalY: 0.3,
            motionPreset: 'pan-left',
          },
          {
            id: s0.id,
            sortOrder: 1,
            caption: 'Golden hour walk',
            motionPreset: 'zoom-out',
          },
        ],
      }),
    });
    expect(reorderRes.status).toBe(200);
    const reordered = (await reorderRes.json()) as UploadSlidesResponse;
    expect(reordered.slides[0].id).toBe(s1.id);
    expect(reordered.slides[0].caption).toBe('Morning in the garden');
    expect(reordered.slides[0].focalX).toBe(0.4);
    expect(reordered.slides[0].motionPreset).toBe('pan-left');
    expect(reordered.slides[1].id).toBe(s0.id);

    // 6. Delete a slide and verify files removed
    const deletedFullUrl = s0.imageFullUrl;
    const deleteSlideRes = await fetch(`${baseUrl}/api/invitations/${slug}/slides/${s0.id}`, {
      method: 'DELETE',
      headers: { 'X-Edit-Token': editToken },
    });
    expect(deleteSlideRes.status).toBe(200);
    const afterDelete = (await deleteSlideRes.json()) as {
      deleted: true;
      slides: PublicInvitation['slides'];
    };
    expect(afterDelete.deleted).toBe(true);
    expect(afterDelete.slides).toHaveLength(1);

    const missingFileRes = await fetch(`${baseUrl}${deletedFullUrl}`);
    expect(missingFileRes.status).toBe(404);

    // 7. Upload custom audio & verify HTTP Range (206 Partial Content)
    const wavBuf = createMinimalWavBuffer(300);
    const audioForm = new FormData();
    audioForm.append('audio', new Blob([wavBuf], { type: 'audio/wav' }), 'our-song.wav');

    const uploadAudioRes = await fetch(`${baseUrl}/api/invitations/${slug}/audio`, {
      method: 'POST',
      headers: { 'X-Edit-Token': editToken },
      body: audioForm,
    });
    expect(uploadAudioRes.status).toBe(201);
    const uploadedAudio = (await uploadAudioRes.json()) as UploadAudioResponse;
    expect(uploadedAudio.audioMode).toBe('custom');
    expect(uploadedAudio.audioOriginalName).toBe('our-song.wav');
    expect(uploadedAudio.audioUrl).toMatch(/^\/media\/.+\.wav$/);

    const rangeRes = await fetch(`${baseUrl}${uploadedAudio.audioUrl}`, {
      headers: { Range: 'bytes=0-99' },
    });
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers.get('content-range')).toMatch(/^bytes 0-99\/\d+$/);
    const rangeBytes = new Uint8Array(await rangeRes.arrayBuffer());
    expect(rangeBytes.byteLength).toBe(100);

    // Path traversal protection on /media/*
    const traversalRes = await fetch(`${baseUrl}/media/..%2F..%2Fpackage.json`);
    expect([400, 403, 404]).toContain(traversalRes.status);

    // Delete custom audio
    const delAudioRes = await fetch(`${baseUrl}/api/invitations/${slug}/audio`, {
      method: 'DELETE',
      headers: { 'X-Edit-Token': editToken },
    });
    expect(delAudioRes.status).toBe(200);
    const delAudioData = (await delAudioRes.json()) as { deleted: true; audioMode: string };
    expect(delAudioData).toEqual({ deleted: true, audioMode: 'preset' });

    // 8. Submit RSVPs & verify summary on /manage (and non-leakage on public GET)
    const rsvp1Res = await fetch(`${baseUrl}/api/invitations/${slug}/rsvps`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guestName: 'Maya Lin',
        email: 'maya@example.com',
        attending: 'yes',
        partySize: 3,
        dietaryNotes: 'Nut allergy',
        message: 'Cannot wait!',
      }),
    });
    expect(rsvp1Res.status).toBe(201);
    const rsvp1 = (await rsvp1Res.json()) as SubmitRsvpResponse;
    expect(rsvp1.rsvp.guestName).toBe('Maya Lin');
    expect(rsvp1.rsvp.partySize).toBe(3);

    await fetch(`${baseUrl}/api/invitations/${slug}/rsvps`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        guestName: 'Liam Patel',
        attending: 'no',
        partySize: 1,
        message: 'Sending love from afar!',
      }),
    });

    const pubRes = await fetch(`${baseUrl}/api/invitations/${slug}`);
    const pubData = (await pubRes.json()) as Record<string, unknown>;
    expect(pubData).not.toHaveProperty('rsvps');
    expect(pubData).not.toHaveProperty('edit_token_hash');

    const manageRes = await fetch(`${baseUrl}/api/invitations/${slug}/manage`, {
      headers: { 'X-Edit-Token': editToken },
    });
    expect(manageRes.status).toBe(200);
    const manageData = (await manageRes.json()) as ManageInvitation;
    expect(manageData.rsvps).toHaveLength(2);
    expect(manageData.rsvpSummary).toEqual({
      totalResponses: 2,
      attendingYes: 1,
      attendingNo: 1,
      attendingMaybe: 0,
      totalGuestsAttending: 3,
    });

    // 9. .ics calendar generation
    const icsRes = await fetch(`${baseUrl}/api/invitations/${slug}/calendar.ics`);
    expect(icsRes.status).toBe(200);
    expect(icsRes.headers.get('content-type')).toContain('text/calendar');
    const icsText = await icsRes.text();
    const unfoldedIcs = icsText.replace(/\r\n /g, '');
    expect(unfoldedIcs).toContain('BEGIN:VCALENDAR');
    expect(unfoldedIcs).toContain('BEGIN:VEVENT');
    expect(unfoldedIcs).toContain("SUMMARY:Aria & Noah's Wedding");
    expect(unfoldedIcs).toContain('DTSTART;TZID=America/Los_Angeles:20270619T170000');
    expect(unfoldedIcs).toContain('LOCATION:Conservatory of Flowers\\, 100 John F Kennedy Dr\\, San Francisco\\, CA');
    expect(unfoldedIcs).toContain('END:VCALENDAR');
  });

  it('enforces sliding-window rate limits on protected POST routes when enabled', async () => {
    const rlDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wedding-rl-test-'));
    const prevMax = process.env.RATE_LIMIT_CREATE_MAX;
    process.env.RATE_LIMIT_CREATE_MAX = '2';

    const rlInstance = createApp({
      dbPath: path.join(rlDir, 'wedding.db'),
      uploadsDir: path.join(rlDir, 'uploads'),
      seedDemo: false,
      rateLimitEnabled: true,
    });
    await rlInstance.ready;

    let rlServer: Server | undefined;
    try {
      await new Promise<void>((resolve) => {
        rlServer = rlInstance.app.listen(0, '127.0.0.1', () => resolve());
      });
      const addr = rlServer!.address() as AddressInfo;
      const rlUrl = `http://127.0.0.1:${addr.port}`;

      for (let i = 0; i < 2; i++) {
        const res = await fetch(`${rlUrl}/api/invitations`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ partner1Name: `Alex${i}`, partner2Name: `Sam${i}` }),
        });
        expect(res.status).toBe(201);
        expect(res.headers.get('x-ratelimit-limit')).toBe('2');
      }

      const blocked = await fetch(`${rlUrl}/api/invitations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partner1Name: 'Spam', partner2Name: 'Bot' }),
      });
      expect(blocked.status).toBe(429);
      expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
      expect(blocked.headers.get('x-ratelimit-remaining')).toBe('0');
    } finally {
      if (prevMax === undefined) {
        delete process.env.RATE_LIMIT_CREATE_MAX;
      } else {
        process.env.RATE_LIMIT_CREATE_MAX = prevMax;
      }
      if (rlServer) {
        await new Promise<void>((resolve, reject) => {
          rlServer!.close((err) => (err ? reject(err) : resolve()));
        });
      }
      rlInstance.db.close();
      fs.rmSync(rlDir, { recursive: true, force: true });
    }
  });
});
