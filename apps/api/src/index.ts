import { createApp } from './server.js';
import { env } from './env.js';

process.on('unhandledRejection', (reason) => {
  console.error('[pawavox-api] unhandledRejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[pawavox-api] uncaughtException:', err);
});

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`[pawavox-api] listening on :${env.PORT} (${env.NODE_ENV})`);
});

function shutdown(signal: string) {
  console.log(`[pawavox-api] ${signal} received, draining connections…`);
  server.close((err) => {
    if (err) {
      console.error('Error during shutdown:', err);
      process.exit(1);
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
