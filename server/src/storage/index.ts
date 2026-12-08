import type { DbAdapter } from './dbAdapter.js';
import { PostgresDbAdapter } from './postgresAdapter.js';
import { SqliteDbAdapter } from './sqliteAdapter.js';

export type {
  CreateInvitationRowInput,
  DbAdapter,
  InsertRsvpRowInput,
  InsertSlideRowInput,
  ReorderSlideRowInput,
  UpdateInvitationRowInput,
} from './dbAdapter.js';
export { PostgresDbAdapter } from './postgresAdapter.js';
export { SqliteDbAdapter } from './sqliteAdapter.js';
export {
  createLocalMediaAdapter,
  createMediaAdapter,
  createVercelBlobAdapter,
  normalizeMediaUrl,
  type MediaAdapter,
} from './mediaAdapter.js';

export function resolvePostgresUrl(explicitUrl?: string): string | undefined {
  const candidate = (
    explicitUrl ??
    process.env.POSTGRES_URL ??
    process.env.DATABASE_URL ??
    ''
  ).trim();
  return candidate.length > 0 ? candidate : undefined;
}

export function createDbAdapter(options: {
  dbPath: string;
  explicitDbPath?: boolean;
  postgresUrl?: string;
}): DbAdapter {
  const pgUrl = options.explicitDbPath
    ? resolvePostgresUrl(options.postgresUrl) && options.postgresUrl
    : resolvePostgresUrl(options.postgresUrl);

  if (pgUrl) {
    return new PostgresDbAdapter(pgUrl);
  }
  return new SqliteDbAdapter(options.dbPath);
}
