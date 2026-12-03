import http from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './db/prisma';
import { initSocketServer } from './socket';

async function bootstrap() {
  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  await prisma.$connect();

  httpServer.listen(env.PORT, () => {
    console.log(`[Savora API] Listening on http://localhost:${env.PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[Savora API] Failed to start:', err);
  process.exit(1);
});
