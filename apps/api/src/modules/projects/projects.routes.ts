import { Router } from 'express';
import { z } from 'zod';
import { projectCreateSchema } from '@teddy/shared';
import { query, withTransaction } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';
import { getClientIp, sendOk } from '../../utils/http.js';
import { recordAudit } from '../audit/audit.service.js';
import { assertProjectAccess } from './projectAccess.js';

const router = Router();
router.use(requireAuth);

const shareSchema = z.object({
  email: z.email(),
  accessLevel: z.enum(['VIEW', 'EDIT', 'ADMIN']),
});

const tagSchema = z.object({
  name: z.string().trim().min(1).max(60),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

router.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');
  const workspaceId = req.query.workspaceId ? String(req.query.workspaceId) : null;
  const favoritesOnly = req.query.favorites === 'true';

  const result = await query(
    `SELECT p.id, p.workspace_id AS "workspaceId", p.folder_id AS "folderId",
            p.name, p.description, p.category_code AS "categoryCode", p.owner_id AS "ownerId",
            CASE WHEN $2 OR p.owner_id = $1 THEN 'ADMIN' ELSE coalesce(pm.access_level, 'VIEW') END AS "accessLevel",
            (SELECT count(*)::int FROM public.tw_diagrams d WHERE d.project_id = p.id AND d.deleted_at IS NULL) AS "diagramCount",
            (SELECT count(*)::int FROM public.tw_documents doc WHERE doc.project_id = p.id AND doc.deleted_at IS NULL) AS "documentCount",
            (f.entity_id IS NOT NULL) AS "isFavorite",
            coalesce((
              SELECT jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'colorHex', t.color_hex))
                FROM public.tw_project_tags pt JOIN public.tw_tags t ON t.id = pt.tag_id
               WHERE pt.project_id = p.id
            ), '[]'::jsonb) AS tags,
            p.created_at AS "createdAt", p.updated_at AS "updatedAt"
       FROM public.tw_projects p
       LEFT JOIN public.tw_project_members pm ON pm.project_id = p.id AND pm.user_id = $1
       LEFT JOIN public.tw_favorites f ON f.user_id = $1 AND f.entity_type = 'PROJECT' AND f.entity_id = p.id
      WHERE p.deleted_at IS NULL
        AND ($2 OR p.owner_id = $1 OR pm.user_id IS NOT NULL)
        AND ($3::uuid IS NULL OR p.workspace_id = $3::uuid)
        AND ($4::boolean = false OR f.entity_id IS NOT NULL)
      ORDER BY p.updated_at DESC`,
    [userId, isAdmin, workspaceId, favoritesOnly]
  );

  sendOk(res, result.rows);
});

router.post('/', validateBody(projectCreateSchema), async (req: AuthenticatedRequest, res) => {
  const { workspaceId, folderId, name, description, categoryCode } = req.body as z.infer<
    typeof projectCreateSchema
  >;
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  const wsCheck = await query(
    'SELECT id FROM public.tw_workspaces WHERE id = $1 AND deleted_at IS NULL AND ($3 OR owner_id = $2)',
    [workspaceId, userId, isAdmin]
  );
  if (!wsCheck.rowCount) throw Errors.forbidden('No tienes permisos en el espacio seleccionado.');

  const result = await query(
    `INSERT INTO public.tw_projects (workspace_id, folder_id, name, description, category_code, owner_id, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $6, $6)
     RETURNING id, workspace_id AS "workspaceId", folder_id AS "folderId", name, description,
               category_code AS "categoryCode", owner_id AS "ownerId", 'ADMIN' AS "accessLevel",
               0 AS "diagramCount", 0 AS "documentCount", false AS "isFavorite",
               created_at AS "createdAt", updated_at AS "updatedAt"`,
    [workspaceId, folderId ?? null, name, description ?? null, categoryCode ?? null, userId]
  );

  await recordAudit({
    userId,
    userEmail: req.user!.email,
    actionCode: 'PROJECT_CREATED',
    entityType: 'PROJECT',
    entityId: result.rows[0].id,
    ipAddress: getClientIp(req),
    meta: { name, workspaceId },
  });

  sendOk(res, { ...result.rows[0], tags: [] }, 201);
});

router.patch('/:id', validateBody(projectCreateSchema.partial()), async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  await assertProjectAccess(id, req.user!.sub, req.user!.roles, 'EDIT');
  const { name, description, categoryCode, folderId, workspaceId } = req.body as Partial<
    z.infer<typeof projectCreateSchema>
  >;

  const result = await query(
    `UPDATE public.tw_projects
        SET name = coalesce($2, name),
            description = coalesce($3, description),
            category_code = coalesce($4, category_code),
            folder_id = CASE WHEN $5::boolean THEN $6::uuid ELSE folder_id END,
            workspace_id = coalesce($7::uuid, workspace_id),
            updated_by = $8
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING id, workspace_id AS "workspaceId", folder_id AS "folderId", name, description,
                category_code AS "categoryCode", updated_at AS "updatedAt"`,
    [
      id,
      name ?? null,
      description ?? null,
      categoryCode ?? null,
      folderId !== undefined,
      folderId ?? null,
      workspaceId ?? null,
      req.user!.sub,
    ]
  );

  sendOk(res, result.rows[0]);
});

router.post('/:id/duplicate', async (req: AuthenticatedRequest, res) => {
  const sourceId = String(req.params.id);
  await assertProjectAccess(sourceId, req.user!.sub, req.user!.roles, 'VIEW');
  const userId = req.user!.sub;

  const newProjectId = await withTransaction(async (client) => {
    const src = await client.query<{
      workspace_id: string;
      folder_id: string | null;
      name: string;
      description: string | null;
      category_code: string | null;
    }>(
      'SELECT workspace_id, folder_id, name, description, category_code FROM public.tw_projects WHERE id = $1 AND deleted_at IS NULL',
      [sourceId]
    );
    const p = src.rows[0];
    if (!p) throw Errors.notFound('Proyecto no encontrado.');

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO public.tw_projects (workspace_id, folder_id, name, description, category_code, owner_id, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $6, $6) RETURNING id`,
      [p.workspace_id, p.folder_id, `${p.name} (Copia)`, p.description, p.category_code, userId]
    );
    const copyId = inserted.rows[0].id;

    await client.query(
      `INSERT INTO public.tw_diagrams (project_id, title, description, diagram_type, scene_json, app_state_json, content_hash, created_by, updated_by)
       SELECT $2, title, description, diagram_type, scene_json, app_state_json, content_hash, $3, $3
         FROM public.tw_diagrams
        WHERE project_id = $1 AND deleted_at IS NULL`,
      [sourceId, copyId, userId]
    );

    return copyId;
  });

  sendOk(res, { id: newProjectId }, 201);
});

router.patch('/:id/favorite', async (req: AuthenticatedRequest, res) => {
  const projectId = String(req.params.id);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'VIEW');
  const userId = req.user!.sub;

  const existing = await query(
    `SELECT 1 FROM public.tw_favorites WHERE user_id = $1 AND entity_type = 'PROJECT' AND entity_id = $2`,
    [userId, projectId]
  );

  if (existing.rowCount && existing.rowCount > 0) {
    await query(
      `DELETE FROM public.tw_favorites WHERE user_id = $1 AND entity_type = 'PROJECT' AND entity_id = $2`,
      [userId, projectId]
    );
    sendOk(res, { isFavorite: false });
  } else {
    await query(
      `INSERT INTO public.tw_favorites (user_id, entity_type, entity_id) VALUES ($1, 'PROJECT', $2)`,
      [userId, projectId]
    );
    sendOk(res, { isFavorite: true });
  }
});

router.post('/:id/tags', validateBody(tagSchema), async (req: AuthenticatedRequest, res) => {
  const projectId = String(req.params.id);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'EDIT');
  const { name, colorHex } = req.body as z.infer<typeof tagSchema>;
  const userId = req.user!.sub;

  const tagRes = await query<{ id: string; name: string; colorHex: string }>(
    `INSERT INTO public.tw_tags (owner_id, name, color_hex)
     VALUES ($1, $2, $3)
     ON CONFLICT (owner_id, name) DO UPDATE SET color_hex = excluded.color_hex
     RETURNING id, name, color_hex AS "colorHex"`,
    [userId, name, colorHex ?? '#475569']
  );

  await query(
    'INSERT INTO public.tw_project_tags (project_id, tag_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [projectId, tagRes.rows[0].id]
  );

  sendOk(res, tagRes.rows[0], 201);
});

router.get('/:id/members', async (req: AuthenticatedRequest, res) => {
  const projectId = String(req.params.id);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'VIEW');

  const members = await query(
    `SELECT pm.user_id AS "userId", u.email, u.full_name AS "fullName",
            pm.access_level AS "accessLevel", pm.granted_at AS "grantedAt"
       FROM public.tw_project_members pm
       JOIN public.tw_users u ON u.id = pm.user_id
      WHERE pm.project_id = $1
      ORDER BY u.full_name`,
    [projectId]
  );
  sendOk(res, members.rows);
});

router.post('/:id/members', validateBody(shareSchema), async (req: AuthenticatedRequest, res) => {
  const projectId = String(req.params.id);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'ADMIN');
  const { email, accessLevel } = req.body as z.infer<typeof shareSchema>;

  const targetUser = await query<{ id: string; full_name: string }>(
    'SELECT id, full_name FROM public.tw_users WHERE lower(email) = $1 AND is_active = true',
    [email.toLowerCase()]
  );
  if (!targetUser.rows[0]) {
    throw Errors.notFound('No existe un usuario activo con ese correo.');
  }

  await query(
    `INSERT INTO public.tw_project_members (project_id, user_id, access_level, granted_by)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (project_id, user_id) DO UPDATE SET access_level = excluded.access_level`,
    [projectId, targetUser.rows[0].id, accessLevel, req.user!.sub]
  );

  await recordAudit({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    actionCode: 'PROJECT_SHARED',
    entityType: 'PROJECT',
    entityId: projectId,
    ipAddress: getClientIp(req),
    meta: { sharedWith: email.toLowerCase(), accessLevel },
  });

  sendOk(res, { userId: targetUser.rows[0].id, accessLevel }, 201);
});

router.delete('/:id/members/:memberId', async (req: AuthenticatedRequest, res) => {
  const projectId = String(req.params.id);
  const memberId = String(req.params.memberId);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'ADMIN');

  await query('DELETE FROM public.tw_project_members WHERE project_id = $1 AND user_id = $2', [
    projectId,
    memberId,
  ]);
  sendOk(res, { removed: true });
});

router.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  await assertProjectAccess(id, req.user!.sub, req.user!.roles, 'ADMIN');

  await query(
    `UPDATE public.tw_projects SET deleted_at = timezone('utc', now()), deleted_by = $2 WHERE id = $1`,
    [id, req.user!.sub]
  );
  await recordAudit({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    actionCode: 'PROJECT_TRASHED',
    entityType: 'PROJECT',
    entityId: id,
    ipAddress: getClientIp(req),
  });
  sendOk(res, { id, deleted: true });
});

export default router;
