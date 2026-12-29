import { Router } from 'express';
import { PERMISSIONS } from '@teddy/shared';
import { query } from '../../db/pool.js';
import { requireAuth, requirePermission, type AuthenticatedRequest } from '../../middleware/auth.js';
import { Errors } from '../../utils/errors.js';
import { sendOk } from '../../utils/http.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  const result = await query(
    `SELECT 'WORKSPACE' AS "entityType", w.id, w.name, NULL::text AS "parentName",
            w.deleted_at AS "deletedAt", u.full_name AS "deletedByName"
       FROM public.tw_workspaces w
       LEFT JOIN public.tw_users u ON u.id = w.deleted_by
      WHERE w.deleted_at IS NOT NULL AND ($2 OR w.owner_id = $1)
     UNION ALL
     SELECT 'PROJECT', p.id, p.name, w.name, p.deleted_at, u.full_name
       FROM public.tw_projects p
       JOIN public.tw_workspaces w ON w.id = p.workspace_id
       LEFT JOIN public.tw_users u ON u.id = p.deleted_by
      WHERE p.deleted_at IS NOT NULL AND ($2 OR p.owner_id = $1)
     UNION ALL
     SELECT 'DIAGRAM', d.id, d.title, p.name, d.deleted_at, u.full_name
       FROM public.tw_diagrams d
       JOIN public.tw_projects p ON p.id = d.project_id
       LEFT JOIN public.tw_users u ON u.id = d.deleted_by
      WHERE d.deleted_at IS NOT NULL AND ($2 OR p.owner_id = $1 OR d.deleted_by = $1)
     UNION ALL
     SELECT 'DOCUMENT', doc.id, doc.title, p.name, doc.deleted_at, u.full_name
       FROM public.tw_documents doc
       JOIN public.tw_projects p ON p.id = doc.project_id
       LEFT JOIN public.tw_users u ON u.id = doc.deleted_by
      WHERE doc.deleted_at IS NOT NULL AND ($2 OR p.owner_id = $1 OR doc.deleted_by = $1)
     ORDER BY "deletedAt" DESC
     LIMIT 100`,
    [userId, isAdmin]
  );

  sendOk(res, result.rows);
});

router.post('/:entity/:id/restore', async (req: AuthenticatedRequest, res) => {
  const entity = String(req.params.entity).toUpperCase();
  const id = String(req.params.id);
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  let updated;
  if (entity === 'WORKSPACE') {
    updated = await query(
      `UPDATE public.tw_workspaces SET deleted_at = NULL, deleted_by = NULL WHERE id = $1 AND ($3 OR owner_id = $2) RETURNING id`,
      [id, userId, isAdmin]
    );
  } else if (entity === 'PROJECT') {
    updated = await query(
      `UPDATE public.tw_projects SET deleted_at = NULL, deleted_by = NULL WHERE id = $1 AND ($3 OR owner_id = $2) RETURNING id`,
      [id, userId, isAdmin]
    );
  } else if (entity === 'DIAGRAM') {
    updated = await query(
      `UPDATE public.tw_diagrams d SET deleted_at = NULL, deleted_by = NULL
         FROM public.tw_projects p
        WHERE d.id = $1 AND d.project_id = p.id AND ($3 OR p.owner_id = $2 OR d.deleted_by = $2) RETURNING d.id`,
      [id, userId, isAdmin]
    );
  } else if (entity === 'DOCUMENT') {
    updated = await query(
      `UPDATE public.tw_documents doc SET deleted_at = NULL, deleted_by = NULL
         FROM public.tw_projects p
        WHERE doc.id = $1 AND doc.project_id = p.id AND ($3 OR p.owner_id = $2 OR doc.deleted_by = $2) RETURNING doc.id`,
      [id, userId, isAdmin]
    );
  } else {
    throw Errors.badRequest('Tipo de entidad inválido.');
  }

  if (!updated.rowCount) throw Errors.notFound('Elemento no encontrado o sin permisos para restaurar.');
  sendOk(res, { id, entity, restored: true });
});

router.delete(
  '/:entity/:id',
  requirePermission(PERMISSIONS.TRASH_PURGE),
  async (req: AuthenticatedRequest, res) => {
    const entity = String(req.params.entity).toUpperCase();
    const id = String(req.params.id);

    const tableMap: Record<string, string> = {
      WORKSPACE: 'tw_workspaces',
      PROJECT: 'tw_projects',
      DIAGRAM: 'tw_diagrams',
      DOCUMENT: 'tw_documents',
    };
    const table = tableMap[entity];
    if (!table) throw Errors.badRequest('Tipo de entidad inválido.');

    await query(`DELETE FROM public.${table} WHERE id = $1 AND deleted_at IS NOT NULL`, [id]);
    sendOk(res, { id, entity, purged: true });
  }
);

export default router;
