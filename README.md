# Wedding Invite — Cinematic Photo Movie & Digital Invitation Studio

Create, customize, and share cinematic wedding invitations that open with a full-screen photo movie set to music and seamlessly transition into an interactive invitation card with RSVP tracking and calendar export.

## Features

- **Cinematic Photo Movie Player**: Multi-act playback with Ken Burns motion, customizable focal points, smooth transitions (`crossfade`, `dip-to-black`, `blur-dissolve`), optional 35mm film grain and light-leak overlays, plus Replay/Skip controls.
- **4 Curated Editorial Themes**:
  - **Ivory & Gold Editorial** — timeless linen paper & champagne-gold accents
  - **Midnight Cinema** — dramatic black-tie letterbox framing & antique brass typography
  - **Botanical Garden** — sage mist paper, forest olive ink & terracotta blush accents
  - **Super 8 Nostalgia** — warm vintage film grain, amber date stamps & light leaks
- **Soundtrack & Audio Engine**: 4 built-in ambient music presets (*Piano Reverie*, *Golden Strings*, *Acoustic Waltz*, *Starlight Harp*) or custom MP3/M4A/WAV/OGG audio upload with configurable start offset and fade-in/out.
- **Interactive Creator Studio**: Live reactive movie preview, drag-and-drop photo ordering, per-slide captions and focal-point picking, custom URL slugs, and private edit-token management.
- **Guest Experience & Sharing**: Built-in RSVP form with guest count & dietary notes, one-click `.ics` calendar download, printable QR code generator, and dynamic Open Graph (`og:title`, `og:description`, `og:image`, `og:url`) metadata for rich WhatsApp & iMessage link previews.
- **Self-Contained Persistence**: Zero external database required — stores invitations and RSVPs in SQLite (`better-sqlite3`) and automatically optimizes uploaded photos to WebP (`sharp`).

## Monorepo Structure

```text
wedding-invite/
├── shared/     # @wedding/shared — TypeScript types, Zod schemas, themes & audio presets
├── server/     # @wedding/server — Express 5 API, SQLite DB, Sharp media pipeline, OG SSR
├── client/     # @wedding/client — React 19 + Vite + Tailwind CSS v4 Studio & Movie Player
├── Dockerfile
├── docker-compose.yml
├── render.yaml
└── .env.example
```

## Prerequisites

- **Node.js 22+**
- **pnpm 10+** (`npm install -g pnpm`)

## Local Development

Install dependencies across all workspace packages:

```bash
pnpm install
```

Start both the backend API server (port `3001`) and Vite dev server (port `5173` with `/api` and `/media` proxied to `3001`):

```bash
pnpm dev
```

Open `http://localhost:5173` in your browser. A seeded demo invitation is available at `/invite/demo-elena-marcus`.

### Typecheck & Tests

```bash
pnpm typecheck
pnpm test
```

## Production Build (Without Docker)

Build `@wedding/shared`, `@wedding/client`, and `@wedding/server`, then start the unified Express server (which serves the built SPA, media files, and API on port `3001`):

```bash
cp .env.example .env
pnpm build && pnpm start
```

Verify the server is healthy:

```bash
curl http://localhost:3001/api/health
```

## Deployment

### Deploy Free on Vercel (Recommended — Instant Global Loads, Zero Cold Starts)

Deploy the entire Studio, Movie Player, API, and dynamic Open Graph previews on **Vercel's 100% Free Hobby Tier** with global edge CDN delivery and zero cold starts:

1. **Import `eddie0078/wedding-invite` on Vercel** — Vercel auto-detects `vercel.json` and builds both the Vite frontend and serverless API automatically.
2. **Connect Free Storage** — In your Vercel Project → **Storage**, connect:
   - Free **Neon Postgres** (automatically sets `POSTGRES_URL` / `DATABASE_URL`)
   - Free **Vercel Blob** (automatically sets `BLOB_READ_WRITE_TOKEN`)
3. **Redeploy — done!** Your live shareable links (`/invite/:slug`) work instantly worldwide for free.

> **Note on Vercel Hobby upload limits:** Photo uploads are automatically resized and compressed client-side and uploaded sequentially so multi-photo drops stay well within Vercel's 4.5 MB request body limit. For custom background music on Vercel Hobby, use an MP3 under 4 MB or pick one of the 4 built-in romantic tracks.

---

### Self-Hosted & Paid Alternatives

If you prefer self-hosting with local SQLite + disk storage (or need custom audio uploads up to 12 MB), **mount a persistent volume at `/app/data`** so your SQLite database and uploaded media survive redeploys.

#### Docker Deployment

The included multi-stage `Dockerfile` builds all workspace packages, installs production dependencies with native addons (`better-sqlite3`, `sharp`), runs as the non-root `node` user, and persists SQLite data and uploads in `/app/data`.

##### One-Command Startup with Docker Compose

```bash
cp .env.example .env
# Edit .env and set PUBLIC_BASE_URL to your public domain (e.g., https://wedding.example.com)

docker compose up -d --build
```

Data is persisted in the `wedding_data` Docker named volume mounted at `/app/data`.

To view logs or stop the service:

```bash
docker compose logs -f
docker compose down
```

#### Render (Blueprint)

1. Push this repository to GitHub/GitLab.
2. In the [Render Dashboard](https://dashboard.render.com/), choose **New → Blueprint** and select your repository.
3. Render automatically reads `render.yaml`, builds the `Dockerfile`, attaches a 5 GB persistent disk at `/app/data`, and configures the `/api/health` health check.
4. Set `PUBLIC_BASE_URL` to your Render service URL (e.g., `https://wedding-invite.onrender.com`) or custom domain.

#### Railway

1. Create a new Railway project from this GitHub repository (Railway automatically detects `Dockerfile`).
2. Add a **Volume** mounted at `/app/data`.
3. Set environment variables:
   - `NODE_ENV=production`
   - `PORT=3001`
   - `WEDDING_DB_PATH=/app/data/wedding.db`
   - `WEDDING_UPLOADS_DIR=/app/data/uploads`
   - `PUBLIC_BASE_URL=https://<your-railway-domain>`
4. Configure the health check path to `/api/health`.

#### Fly.io

1. Install `flyctl` and initialize the app:
   ```bash
   fly launch --no-deploy
   ```
2. Create a persistent volume in your region:
   ```bash
   fly volumes create wedding_data --size 5
   ```
3. In `fly.toml`, mount the volume at `/app/data` and set `internal_port = 3001` with an HTTP check on `/api/health`:
   ```toml
   [mounts]
     source = "wedding_data"
     destination = "/app/data"
   ```
4. Set your public base URL and deploy:
   ```bash
   fly secrets set PUBLIC_BASE_URL=https://<your-app>.fly.dev
   fly deploy
   ```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `POSTGRES_URL` / `DATABASE_URL` | *(unset — uses local SQLite)* | Neon Postgres connection string (auto-set when connecting Neon Postgres in Vercel Storage). |
| `BLOB_READ_WRITE_TOKEN` | *(unset — uses local disk)* | Vercel Blob token for photo & audio media storage (auto-set when connecting Vercel Blob in Vercel Storage). |
| `PORT` | `3001` | Port the HTTP server listens on (self-hosted / Docker). |
| `NODE_ENV` | `development` (`production` in Docker) | Node runtime mode (`development`, `production`, or `test`). |
| `PUBLIC_BASE_URL` | Inferred from request headers | Public origin (e.g., `https://wedding.example.com`) used for absolute `og:image` and `og:url` link previews on WhatsApp and iMessage. |
| `WEDDING_DB_PATH` | `./data/wedding.db` (`/app/data/wedding.db` in Docker) | Filesystem path for the SQLite database file (when `POSTGRES_URL` is not set). |
| `WEDDING_UPLOADS_DIR` | `./data/uploads` (`/app/data/uploads` in Docker) | Directory for processed WebP photos and custom uploaded audio files (when `BLOB_READ_WRITE_TOKEN` is not set). |
