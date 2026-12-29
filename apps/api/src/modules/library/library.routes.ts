import { Router } from 'express';
import { z } from 'zod';
import { libraryItemCreateSchema, PERMISSIONS } from '@teddy/shared';
import { query } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';
import { sendOk } from '../../utils/http.js';

const router = Router();
router.use(requireAuth);

router.get('/categories', async (_req, res) => {
  const result = await query(
    `SELECT id, code, name, description, sort_order AS "sortOrder"
       FROM public.tw_library_categories
      ORDER BY sort_order, name`
  );
  sendOk(res, result.rows);
});

router.get('/items', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');
  const categoryId = req.query.categoryId ? String(req.query.categoryId) : null;

  const result = await query(
    `SELECT li.id, li.category_id AS "categoryId", lc.code AS "categoryCode",
            li.name, li.description, li.scope, li.workspace_id AS "workspaceId",
            li.items_json AS "itemsJson", li.created_by AS "createdBy",
            li.created_at AS "createdAt", li.updated_at AS "updatedAt"
       FROM public.tw_library_items li
       JOIN public.tw_library_categories lc ON lc.id = li.category_id
      WHERE ($1::uuid IS NULL OR li.category_id = $1::uuid)
        AND (
          li.scope = 'SYSTEM'
          OR li.created_by = $2
          OR $3
          OR (li.scope = 'WORKSPACE' AND EXISTS (
            SELECT 1 FROM public.tw_workspaces w
             WHERE w.id = li.workspace_id AND (w.owner_id = $2 OR EXISTS (
               SELECT 1 FROM public.tw_projects p
                 JOIN public.tw_project_members pm ON pm.project_id = p.id
                WHERE p.workspace_id = w.id AND pm.user_id = $2
             ))
          ))
        )
      ORDER BY li.updated_at DESC`,
    [categoryId, userId, isAdmin]
  );
  sendOk(res, result.rows);
});

router.post('/items', validateBody(libraryItemCreateSchema), async (req: AuthenticatedRequest, res) => {
  const body = req.body as z.infer<typeof libraryItemCreateSchema>;
  const canPublish =
    req.user!.roles.includes('ADMIN') || req.user!.permissions.includes(PERMISSIONS.LIBRARY_PUBLISH);

  if (body.scope === 'SYSTEM' && !canPublish) {
    throw Errors.forbidden('Solo administradores pueden publicar componentes globales.');
  }

  const inserted = await query(
    `INSERT INTO public.tw_library_items (category_id, name, description, scope, workspace_id, items_json, created_by)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
     RETURNING id, category_id AS "categoryId", name, description, scope, workspace_id AS "workspaceId",
               items_json AS "itemsJson", created_by AS "createdBy", created_at AS "createdAt", updated_at AS "updatedAt"`,
    [
      body.categoryId,
      body.name,
      body.description ?? null,
      body.scope,
      body.workspaceId ?? null,
      JSON.stringify(body.itemsJson),
      req.user!.sub,
    ]
  );
  sendOk(res, inserted.rows[0], 201);
});

router.delete('/items/:id', async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  const del = await query(
    `DELETE FROM public.tw_library_items
      WHERE id = $1 AND ($3 OR created_by = $2)
      RETURNING id`,
    [id, userId, isAdmin]
  );
  if (!del.rowCount) throw Errors.notFound('Componente no encontrado o sin permisos.');
  sendOk(res, { id, deleted: true });
});

router.get('/templates', async (_req, res) => {
  const result = await query(
    `SELECT id, name, description, diagram_type AS "diagramType",
            category_code AS "categoryCode", scene_json AS "sceneJson",
            is_system AS "isSystem", created_at AS "createdAt"
       FROM public.tw_diagram_templates
      ORDER BY is_system DESC, name`
  );
  sendOk(res, result.rows);
});

export default router;
