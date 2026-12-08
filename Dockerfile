# syntax=docker/dockerfile:1

# ------------------------------------------------------------------------------
# Stage 1: Build @wedding/shared, @wedding/client, and @wedding/server
# Uses Debian Bookworm slim (glibc) for clean better-sqlite3 & sharp support
# ------------------------------------------------------------------------------
FROM node:22-bookworm-slim AS builder

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@latest

WORKDIR /app

# Copy workspace manifests first for optimal layer caching
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY shared/package.json ./shared/package.json
COPY server/package.json ./server/package.json
COPY client/package.json ./client/package.json

RUN pnpm install --frozen-lockfile

# Copy source and build all workspace packages
COPY shared ./shared
COPY server ./server
COPY client ./client

RUN pnpm build \
  && pnpm prune --prod

# ------------------------------------------------------------------------------
# Stage 2: Minimal non-root production runtime image
# ------------------------------------------------------------------------------
FROM node:22-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001
ENV WEDDING_DB_PATH=/app/data/wedding.db
ENV WEDDING_UPLOADS_DIR=/app/data/uploads

# Create persistent data directory owned by the non-root node user
RUN mkdir -p /app/data/uploads && chown -R node:node /app/data

# Workspace metadata & pruned production node_modules (including better-sqlite3 & sharp)
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/shared/package.json ./shared/package.json
COPY --from=builder --chown=node:node /app/shared/node_modules ./shared/node_modules
COPY --from=builder --chown=node:node /app/server/package.json ./server/package.json
COPY --from=builder --chown=node:node /app/server/node_modules ./server/node_modules

# Compiled bundles & runtime static assets
COPY --from=builder --chown=node:node /app/shared/dist ./shared/dist
COPY --from=builder --chown=node:node /app/server/dist ./server/dist
COPY --from=builder --chown=node:node /app/server/assets ./server/assets
COPY --from=builder --chown=node:node /app/client/dist ./client/dist

USER node

EXPOSE 3001

VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://localhost:' + (process.env.PORT || 3001) + '/api/health').then((r) => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1))"

CMD ["node", "server/dist/index.js"]
