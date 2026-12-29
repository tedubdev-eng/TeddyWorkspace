import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { env } from './config/env.js';
import { checkDatabaseHealth } from './db/pool.js';
import { attachRequestId, errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './modules/auth/auth.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import workspacesRoutes from './modules/workspaces/workspaces.routes.js';
import projectsRoutes from './modules/projects/projects.routes.js';
import diagramsRoutes from './modules/diagrams/diagrams.routes.js';
import libraryRoutes from './modules/library/library.routes.js';
import documentsRoutes from './modules/documents/documents.routes.js';
import filesRoutes from './modules/files/files.routes.js';
import trashRoutes from './modules/trash/trash.routes.js';
import settingsRoutes from './modules/settings/settings.routes.js';
import { Errors } from './utils/errors.js';
import exportsRoutes from './modules/exports/exports.routes.js';

function isAllowedOrigin(origin: string): boolean {
  if (env.corsOrigins.includes(origin)) return true;
  // Permite Deploy Previews y permalinks propios de teddy-workspace en Netlify
  if (/^https:\/\/[a-z0-9-]+--teddy-workspace\.netlify\.app$/i.test(origin)) return true;
  return false;
}

export function createApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(attachRequestId);
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || isAllowedOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(Errors.forbidden('Origen no permitido por CORS'));
      },
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '15mb' }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get('/api/v1/health', async (_req, res) => {
    const dbStatus = await checkDatabaseHealth();
    res.json({
      ok: true,
      data: {
        service: 'teddy-workspace-api',
        version: '0.1.0',
        database: dbStatus,
        authConfigured: env.isJwtConfigured,
        storageMode: env.isSupabaseStorageConfigured ? 'supabase-storage' : 'private-local',
      },
    });
  });

  app.use('/api/v1/auth', authLimiter, authRoutes);
  app.use('/api/v1/users', usersRoutes);
  app.use('/api/v1/dashboard', dashboardRoutes);
  app.use('/api/v1/workspaces', workspacesRoutes);
  app.use('/api/v1/projects', projectsRoutes);
  app.use('/api/v1/diagrams', diagramsRoutes);
  app.use('/api/v1/library', libraryRoutes);
  app.use('/api/v1/documents', documentsRoutes);
  app.use('/api/v1/files', filesRoutes);
  app.use('/api/v1/trash', trashRoutes);
  app.use('/api/v1/settings', settingsRoutes);
  app.use('/api/v1/exports', exportsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
