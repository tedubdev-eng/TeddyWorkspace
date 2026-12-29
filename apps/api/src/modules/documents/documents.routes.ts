import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { documentLinkCreateSchema } from '@teddy/shared';
import { env } from '../../config/env.js';
import { query, withTransaction } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { saveBufferToPrivateStorage } from '../../storage/localStorage.js';
import { Errors } from '../../utils/errors.js';
import { sendOk } from '../../utils/http.js';
import { assertProjectAccess } from '../projects/projectAccess.js';

const router = Router();
router.use(requireAuth);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024 },
});

router.get('/project/:projectId', async (req: AuthenticatedRequest, res) => {
  const projectId = String(req.params.projectId);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'VIEW');

  const docs = await query(
    `SELECT d.id, d.project_id AS "projectId", d.file_id AS "fileId", d.doc_type AS "docType",
            d.title, d.description, d.external_url AS "externalUrl",
            f.original_name AS "originalName", f.mime_type AS "mimeType", f.size_bytes::bigint AS "sizeBytes",
            d.created_at AS "createdAt", d.updated_at AS "updatedAt"
       FROM public.tw_documents d
       LEFT JOIN public.tw_files f ON f.id = d.file_id
      WHERE d.project_id = $1 AND d.deleted_at IS NULL
      ORDER BY d.updated_at DESC`,
    [projectId]
  );

  sendOk(
    res,
    docs.rows.map((row) => ({
      ...row,
      sizeBytes: row.sizeBytes !== null ? Number(row.sizeBytes) : null,
    }))
  );
});

router.post(
  '/project/:projectId/link',
  validateBody(documentLinkCreateSchema),
  async (req: AuthenticatedRequest, res) => {
    const projectId = String(req.params.projectId);
    await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'EDIT');
    const { title, description, externalUrl } = req.body as z.infer<typeof documentLinkCreateSchema>;

    const result = await query(
      `INSERT INTO public.tw_documents (project_id, doc_type, title, description, external_url, created_by)
       VALUES ($1, 'LINK', $2, $3, $4, $5)
       RETURNING id, project_id AS "projectId", file_id AS "fileId", doc_type AS "docType",
                 title, description, external_url AS "externalUrl",
                 NULL AS "originalName", NULL AS "mimeType", NULL AS "sizeBytes",
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [projectId, title, description ?? null, externalUrl, req.user!.sub]
    );
    sendOk(res, result.rows[0], 201);
  }
);

router.post(
  '/project/:projectId/file',
  upload.single('file'),
  async (req: AuthenticatedRequest, res) => {
    const projectId = String(req.params.projectId);
    await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'EDIT');

    if (!req.file) {
      throw Errors.badRequest('Debes adjuntar un archivo.');
    }
    const title = String(req.body?.title ?? req.file.originalname).trim().slice(0, 180);
    const description = req.body?.description ? String(req.body.description).trim().slice(0, 800) : null;

    const stored = await saveBufferToPrivateStorage(
      'attachments',
      req.file.originalname,
      req.file.buffer,
      req.file.mimetype
    );

    const doc = await withTransaction(async (client) => {
      const fileRes = await client.query<{ id: string }>(
        `INSERT INTO public.tw_files (storage_key, original_name, mime_type, size_bytes, sha256_hash, bucket_type, uploaded_by)
         VALUES ($1, $2, $3, $4, $5, 'DOCUMENT', $6)
         RETURNING id`,
        [
          stored.storageKey,
          req.file!.originalname,
          req.file!.mimetype,
          stored.sizeBytes,
          stored.sha256Hash,
          req.user!.sub,
        ]
      );
      const docRes = await client.query(
        `INSERT INTO public.tw_documents (project_id, file_id, doc_type, title, description, created_by)
         VALUES ($1, $2, 'FILE', $3, $4, $5)
         RETURNING id, project_id AS "projectId", file_id AS "fileId", doc_type AS "docType",
                   title, description, external_url AS "externalUrl",
                   created_at AS "createdAt", updated_at AS "updatedAt"`,
        [projectId, fileRes.rows[0].id, title, description, req.user!.sub]
      );
      return {
        ...docRes.rows[0],
        originalName: req.file!.originalname,
        mimeType: req.file!.mimetype,
        sizeBytes: stored.sizeBytes,
      };
    });

    sendOk(res, doc, 201);
  }
);

router.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const docRes = await query<{ project_id: string }>(
    'SELECT project_id FROM public.tw_documents WHERE id = $1 AND deleted_at IS NULL',
    [id]
  );
  if (!docRes.rows[0]) throw Errors.notFound('Documento no encontrado.');
  await assertProjectAccess(docRes.rows[0].project_id, req.user!.sub, req.user!.roles, 'EDIT');

  await query(
    `UPDATE public.tw_documents SET deleted_at = timezone('utc', now()), deleted_by = $2 WHERE id = $1`,
    [id, req.user!.sub]
  );
  sendOk(res, { id, deleted: true });
});

export default router;
