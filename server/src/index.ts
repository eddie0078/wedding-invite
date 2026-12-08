import type { Server } from 'node:http';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 3001);
const instance = createApp();

export const { app, db, ready } = instance;

let server: Server | null = null;
let shuttingDown = false;

function closeDatabase(): void {
  try {
    if (db.open) {
      db.close();
    }
  } catch (err) {
    console.error('Error closing SQLite database:', err);
  }
}

function gracefulShutdown(signal: NodeJS.Signals): void {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`Received ${signal}, shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error('Graceful shutdown timed out; forcing exit.');
    closeDatabase();
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  if (server) {
    server.close((err) => {
      clearTimeout(forceExitTimer);
      if (err) {
        console.error('Error closing HTTP server:', err);
      }
      closeDatabase();
      process.exit(err ? 1 : 0);
    });
  } else {
    clearTimeout(forceExitTimer);
    closeDatabase();
    process.exit(0);
  }
}

if (process.env.NODE_ENV !== 'test') {
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  ready
    .then(() => {
      if (shuttingDown) return;
      server = app.listen(PORT, () => {
        console.log(`Wedding Invite server listening on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to initialize Wedding Invite server:', err);
      closeDatabase();
      process.exit(1);
    });
}
