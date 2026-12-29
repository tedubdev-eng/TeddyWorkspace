import { Router } from 'express';
import { z } from 'zod';
import { folderCreateSchema, workspaceCreateSchema } from '@teddy/shared';
import { query } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';
import { getClientIp, sendOk } from '../../utils/http.js';
import { recordAudit } from '../audit/audit.service.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  const result = await query(
    `SELECT w.id, w.name, w.description, w.color_hex AS "colorHex", w.owner_id AS "ownerId",
            (SELECT count(*)::int FROM public.tw_projects p WHERE p.workspace_id = w.id AND p.deleted_at IS NULL) AS "projectCount",
            (SELECT count(*)::int FROM public.tw_diagrams d JOIN public.tw_projects p ON p.id = d.project_id WHERE p.workspace_id = w.id AND d.deleted_at IS NULL AND p.deleted_at IS NULL) AS "diagramCount",
            (f.entity_id IS NOT NULL) AS "isFavorite",
            w.created_at AS "createdAt", w.updated_at AS "updatedAt"
       FROM public.tw_workspaces w
       LEFT JOIN public.tw_favorites f ON f.user_id = $1 AND f.entity_type = 'WORKSPACE' AND f.entity_id = w.id
      WHERE w.deleted_at IS NULL
        AND ($2 OR w.owner_id = $1 OR EXISTS (
          SELECT 1 FROM public.tw_projects p
            JOIN public.tw_project_members pm ON pm.project_id = p.id
           WHERE p.workspace_id = w.id AND pm.user_id = $1 AND p.deleted_at IS NULL
        ))
      ORDER BY w.updated_at DESC`,
    [userId, isAdmin]
  );

  sendOk(res, result.rows);
});

router.post('/', validateBody(workspaceCreateSchema), async (req: AuthenticatedRequest, res) => {
  const { name, description, colorHex } = req.body as z.infer<typeof workspaceCreateSchema>;
  const userId = req.user!.sub;

  const result = await query(
    `INSERT INTO public.tw_workspaces (name, description, color_hex, owner_id, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $4, $4)
     RETURNING id, name, description, color_hex AS "colorHex", owner_id AS "ownerId",
               0 AS "projectCount", 0 AS "diagramCount", false AS "isFavorite",
               created_at AS "createdAt", updated_at AS "updatedAt"`,
    [name, description ?? null, colorHex ?? '#1E3A5F', userId]
  );

  const ws = result.rows[0];
  await recordAudit({
    userId,
    userEmail: req.user!.email,
    actionCode: 'WORKSPACE_CREATED',
    entityType: 'WORKSPACE',
    entityId: ws.id,
    ipAddress: getClientIp(req),
    meta: { name },
  });

  sendOk(res, ws, 201);
});

router.patch('/:id', validateBody(workspaceCreateSchema.partial()), async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const { name, description, colorHex } = req.body as Partial<z.infer<typeof workspaceCreateSchema>>;
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  const result = await query(
    `UPDATE public.tw_workspaces
        SET name = coalesce($2, name),
            description = coalesce($3, description),
            color_hex = coalesce($4, color_hex),
            updated_by = $5
      WHERE id = $1 AND deleted_at IS NULL AND ($6 OR owner_id = $5)
      RETURNING id, name, description, color_hex AS "colorHex", updated_at AS "updatedAt"`,
    [id, name ?? null, description ?? null, colorHex ?? null, userId, isAdmin]
  );

  if (!result.rowCount) throw Errors.notFound('Espacio de trabajo no encontrado o sin permisos.');
  sendOk(res, result.rows[0]);
});

router.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  const result = await query(
    `UPDATE public.tw_workspaces
        SET deleted_at = timezone('utc', now()), deleted_by = $2
      WHERE id = $1 AND deleted_at IS NULL AND ($3 OR owner_id = $2)
      RETURNING id`,
    [id, userId, isAdmin]
  );

  if (!result.rowCount) throw Errors.notFound('Espacio de trabajo no encontrado o sin permisos.');
  await recordAudit({
    userId,
    userEmail: req.user!.email,
    actionCode: 'WORKSPACE_TRASHED',
    entityType: 'WORKSPACE',
    entityId: id,
    ipAddress: getClientIp(req),
  });
  sendOk(res, { id, deleted: true });
});

router.get('/:id/folders', async (req: AuthenticatedRequest, res) => {
  const workspaceId = String(req.params.id);
  const result = await query(
    `SELECT id, workspace_id AS "workspaceId", parent_folder_id AS "parentFolderId",
            name, sort_order AS "sortOrder", created_at AS "createdAt", updated_at AS "updatedAt"
       FROM public.tw_folders
      WHERE workspace_id = $1 AND deleted_at IS NULL
      ORDER BY sort_order, name`,
    [workspaceId]
  );
  sendOk(res, result.rows);
});

router.post('/:id/folders', validateBody(folderCreateSchema), async (req: AuthenticatedRequest, res) => {
  const workspaceId = String(req.params.id);
  const { name, parentFolderId } = req.body as z.infer<typeof folderCreateSchema>;
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  const wsCheck = await query(
    'SELECT id FROM public.tw_workspaces WHERE id = $1 AND deleted_at IS NULL AND ($3 OR owner_id = $2)',
    [workspaceId, userId, isAdmin]
  );
  if (!wsCheck.rowCount) throw Errors.forbidden('No tienes acceso para crear carpetas en este espacio.');

  const result = await query(
    `INSERT INTO public.tw_folders (workspace_id, parent_folder_id, name, created_by)
     VALUES ($1, $2, $3, $4)
     RETURNING id, workspace_id AS "workspaceId", parent_folder_id AS "parentFolderId",
               name, sort_order AS "sortOrder", created_at AS "createdAt", updated_at AS "updatedAt"`,
    [workspaceId, parentFolderId ?? null, name, userId]
  );
  sendOk(res, result.rows[0], 201);
});

router.delete('/folders/:folderId', async (req: AuthenticatedRequest, res) => {
  const folderId = String(req.params.folderId);
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  const result = await query(
    `UPDATE public.tw_folders f
        SET deleted_at = timezone('utc', now())
       FROM public.tw_workspaces w
      WHERE f.id = $1 AND f.workspace_id = w.id AND f.deleted_at IS NULL
        AND ($3 OR w.owner_id = $2)
      RETURNING f.id`,
    [folderId, userId, isAdmin]
  );
  if (!result.rowCount) throw Errors.notFound('Carpeta no encontrada o sin permisos.');
  sendOk(res, { id: folderId, deleted: true });
});

export default router;
