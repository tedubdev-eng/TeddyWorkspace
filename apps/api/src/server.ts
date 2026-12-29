import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { closePool } from './db/pool.js';
import { ensureStorageDirectories } from './storage/localStorage.js';
import { attachWebSocketServer } from './ws/wsServer.js';

async function bootstrap(): Promise<void> {
  await ensureStorageDirectories();
  const app = createApp();
  const server = http.createServer(app);
  attachWebSocketServer(server);

  server.listen(env.PORT, () => {
    console.log(`[Teddy Workspace API] Escuchando en http://localhost:${env.PORT}`);
    if (!env.isDatabaseConfigured) {
      console.warn('[AVISO] DATABASE_URL no está configurada. Define la conexión Supabase en apps/api/.env.');
    }
    if (!env.isJwtConfigured) {
      console.warn('[AVISO] Secretos JWT no configurados o menores a 32 caracteres en apps/api/.env.');
    }
  });

  const shutdown = async () => {
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Fatal Startup Error]', err);
  process.exit(1);
});
