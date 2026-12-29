import { Router } from 'express';
import multer from 'multer';
import { env } from '../../config/env.js';
import { query } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import {
  readBufferFromPrivateStorage,
  saveBufferToPrivateStorage,
} from '../../storage/localStorage.js';
import { Errors } from '../../utils/errors.js';
import { sendOk } from '../../utils/http.js';
import { assertProjectAccess } from '../projects/projectAccess.js';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 },
});

router.post('/', upload.single('file'), async (req: AuthenticatedRequest, res) => {
  if (!req.file) throw Errors.badRequest('No se recibió ningún archivo.');
  const stored = await saveBufferToPrivateStorage(
    'files',
    req.file.originalname,
    req.file.buffer,
    req.file.mimetype
  );

  const inserted = await query(
    `INSERT INTO public.tw_files (storage_key, original_name, mime_type, size_bytes, sha256_hash, bucket_type, uploaded_by)
     VALUES ($1, $2, $3, $4, $5, 'DIAGRAM_IMAGE', $6)
     RETURNING id, original_name AS "originalName", mime_type AS "mimeType", size_bytes AS "sizeBytes", created_at AS "createdAt"`,
    [
      stored.storageKey,
      req.file.originalname,
      req.file.mimetype,
      stored.sizeBytes,
      stored.sha256Hash,
      req.user!.sub,
    ]
  );

  sendOk(res, inserted.rows[0], 201);
});

router.get('/:id/download', async (req: AuthenticatedRequest, res) => {
  const fileId = String(req.params.id);
  const fileRes = await query<{
    id: string;
    storage_key: string;
    original_name: string;
    mime_type: string;
    uploaded_by: string | null;
  }>(
    'SELECT id, storage_key, original_name, mime_type, uploaded_by FROM public.tw_files WHERE id = $1',
    [fileId]
  );

  const file = fileRes.rows[0];
  if (!file) throw Errors.notFound('Archivo no encontrado.');

  const isAdmin = req.user!.roles.includes('ADMIN');
  if (!isAdmin && file.uploaded_by !== req.user!.sub) {
    const linkedProject = await query<{ project_id: string }>(
      `SELECT project_id FROM public.tw_documents WHERE file_id = $1 AND deleted_at IS NULL
       UNION
       SELECT d.project_id FROM public.tw_diagram_files df
         JOIN public.tw_diagrams d ON d.id = df.diagram_id
        WHERE df.file_id = $1 AND d.deleted_at IS NULL
       LIMIT 1`,
      [fileId]
    );
    if (!linkedProject.rows[0]) {
      throw Errors.forbidden('No tienes acceso a este archivo.');
    }
    await assertProjectAccess(linkedProject.rows[0].project_id, req.user!.sub, req.user!.roles, 'VIEW');
  }

  const buffer = await readBufferFromPrivateStorage(file.storage_key);

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${encodeURIComponent(file.original_name)}"`
  );
  res.send(buffer);
});

export default router;
