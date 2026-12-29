import { Router } from 'express';
import { query } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { sendOk } from '../../utils/http.js';

const router = Router();
router.use(requireAuth);

router.get('/summary', async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  const countsRes = await query<{
    workspace_count: string;
    project_count: string;
    diagram_count: string;
    shared_count: string;
  }>(
    `SELECT
       (SELECT count(*)::text FROM public.tw_workspaces w
         WHERE w.deleted_at IS NULL AND ($2 OR w.owner_id = $1)) AS workspace_count,
       (SELECT count(DISTINCT p.id)::text FROM public.tw_projects p
         LEFT JOIN public.tw_project_members pm ON pm.project_id = p.id AND pm.user_id = $1
         WHERE p.deleted_at IS NULL AND ($2 OR p.owner_id = $1 OR pm.user_id IS NOT NULL)) AS project_count,
       (SELECT count(DISTINCT d.id)::text FROM public.tw_diagrams d
         JOIN public.tw_projects p ON p.id = d.project_id
         LEFT JOIN public.tw_project_members pm ON pm.project_id = p.id AND pm.user_id = $1
         WHERE d.deleted_at IS NULL AND p.deleted_at IS NULL AND ($2 OR p.owner_id = $1 OR pm.user_id IS NOT NULL)) AS diagram_count,
       (SELECT count(*)::text FROM public.tw_project_members pm
         JOIN public.tw_projects p ON p.id = pm.project_id
         WHERE pm.user_id = $1 AND p.owner_id <> $1 AND p.deleted_at IS NULL) AS shared_count`,
    [userId, isAdmin]
  );

  const recentDiagrams = await query(
    `SELECT d.id, d.project_id AS "projectId", p.name AS "projectName",
            p.workspace_id AS "workspaceId", w.name AS "workspaceName",
            d.title, d.description, d.diagram_type AS "diagramType",
            d.current_version_no AS "currentVersionNo",
            (f.entity_id IS NOT NULL) AS "isFavorite",
            CASE WHEN $2 OR p.owner_id = $1 THEN 'ADMIN' ELSE coalesce(pm.access_level, 'VIEW') END AS "accessLevel",
            d.created_at AS "createdAt", d.updated_at AS "updatedAt",
            u.full_name AS "updatedByName"
       FROM public.tw_diagrams d
       JOIN public.tw_projects p ON p.id = d.project_id
       JOIN public.tw_workspaces w ON w.id = p.workspace_id
       LEFT JOIN public.tw_project_members pm ON pm.project_id = p.id AND pm.user_id = $1
       LEFT JOIN public.tw_favorites f ON f.user_id = $1 AND f.entity_type = 'DIAGRAM' AND f.entity_id = d.id
       LEFT JOIN public.tw_users u ON u.id = d.updated_by
      WHERE d.deleted_at IS NULL AND p.deleted_at IS NULL
        AND ($2 OR p.owner_id = $1 OR pm.user_id IS NOT NULL)
      ORDER BY d.updated_at DESC
      LIMIT 8`,
    [userId, isAdmin]
  );

  const favoriteProjects = await query(
    `SELECT p.id, p.workspace_id AS "workspaceId", p.folder_id AS "folderId",
            p.name, p.description, p.category_code AS "categoryCode", p.owner_id AS "ownerId",
            CASE WHEN $2 OR p.owner_id = $1 THEN 'ADMIN' ELSE coalesce(pm.access_level, 'VIEW') END AS "accessLevel",
            (SELECT count(*)::int FROM public.tw_diagrams d WHERE d.project_id = p.id AND d.deleted_at IS NULL) AS "diagramCount",
            (SELECT count(*)::int FROM public.tw_documents doc WHERE doc.project_id = p.id AND doc.deleted_at IS NULL) AS "documentCount",
            true AS "isFavorite",
            p.created_at AS "createdAt", p.updated_at AS "updatedAt"
       FROM public.tw_favorites f
       JOIN public.tw_projects p ON p.id = f.entity_id AND f.entity_type = 'PROJECT'
       LEFT JOIN public.tw_project_members pm ON pm.project_id = p.id AND pm.user_id = $1
      WHERE f.user_id = $1 AND p.deleted_at IS NULL
        AND ($2 OR p.owner_id = $1 OR pm.user_id IS NOT NULL)
      ORDER BY p.updated_at DESC
      LIMIT 6`,
    [userId, isAdmin]
  );

  const sharedProjects = await query(
    `SELECT p.id, p.workspace_id AS "workspaceId", p.folder_id AS "folderId",
            p.name, p.description, p.category_code AS "categoryCode", p.owner_id AS "ownerId",
            pm.access_level AS "accessLevel",
            (SELECT count(*)::int FROM public.tw_diagrams d WHERE d.project_id = p.id AND d.deleted_at IS NULL) AS "diagramCount",
            (SELECT count(*)::int FROM public.tw_documents doc WHERE doc.project_id = p.id AND doc.deleted_at IS NULL) AS "documentCount",
            (f.entity_id IS NOT NULL) AS "isFavorite",
            p.created_at AS "createdAt", p.updated_at AS "updatedAt"
       FROM public.tw_project_members pm
       JOIN public.tw_projects p ON p.id = pm.project_id
       LEFT JOIN public.tw_favorites f ON f.user_id = $1 AND f.entity_type = 'PROJECT' AND f.entity_id = p.id
      WHERE pm.user_id = $1 AND p.owner_id <> $1 AND p.deleted_at IS NULL
      ORDER BY p.updated_at DESC
      LIMIT 6`,
    [userId]
  );

  const recentActivity = await query(
    `SELECT id, user_id AS "userId", user_email AS "userEmail",
            action_code AS "actionCode", entity_type AS "entityType",
            entity_id AS "entityId", ip_address AS "ipAddress",
            meta_json AS "metaJson", created_at AS "createdAt"
       FROM public.tw_audit_logs
      WHERE ($2 OR user_id = $1)
      ORDER BY created_at DESC
      LIMIT 10`,
    [userId, isAdmin]
  );

  const c = countsRes.rows[0];
  sendOk(res, {
    workspaceCount: Number(c?.workspace_count ?? 0),
    projectCount: Number(c?.project_count ?? 0),
    diagramCount: Number(c?.diagram_count ?? 0),
    sharedCount: Number(c?.shared_count ?? 0),
    recentDiagrams: recentDiagrams.rows,
    favoriteProjects: favoriteProjects.rows.map((p) => ({ ...p, tags: [] })),
    sharedProjects: sharedProjects.rows.map((p) => ({ ...p, tags: [] })),
    recentActivity: recentActivity.rows,
  });
});

router.get('/search', async (req: AuthenticatedRequest, res) => {
  const q = String(req.query.q ?? '').trim();
  if (q.length < 2) {
    sendOk(res, { workspaces: [], projects: [], diagrams: [], documents: [] });
    return;
  }

  const pattern = `%${q}%`;
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  const [workspaces, projects, diagrams, documents] = await Promise.all([
    query(
      `SELECT id, name, description, color_hex AS "colorHex", updated_at AS "updatedAt"
         FROM public.tw_workspaces
        WHERE deleted_at IS NULL AND ($2 OR owner_id = $1)
          AND (name ILIKE $3 OR coalesce(description, '') ILIKE $3)
        LIMIT 8`,
      [userId, isAdmin, pattern]
    ),
    query(
      `SELECT p.id, p.workspace_id AS "workspaceId", p.name, p.description, p.updated_at AS "updatedAt"
         FROM public.tw_projects p
         LEFT JOIN public.tw_project_members pm ON pm.project_id = p.id AND pm.user_id = $1
        WHERE p.deleted_at IS NULL AND ($2 OR p.owner_id = $1 OR pm.user_id IS NOT NULL)
          AND (p.name ILIKE $3 OR coalesce(p.description, '') ILIKE $3)
        LIMIT 10`,
      [userId, isAdmin, pattern]
    ),
    query(
      `SELECT d.id, d.project_id AS "projectId", p.name AS "projectName", d.title, d.diagram_type AS "diagramType", d.updated_at AS "updatedAt"
         FROM public.tw_diagrams d
         JOIN public.tw_projects p ON p.id = d.project_id
         LEFT JOIN public.tw_project_members pm ON pm.project_id = p.id AND pm.user_id = $1
        WHERE d.deleted_at IS NULL AND p.deleted_at IS NULL
          AND ($2 OR p.owner_id = $1 OR pm.user_id IS NOT NULL)
          AND (d.title ILIKE $3 OR coalesce(d.description, '') ILIKE $3)
        LIMIT 12`,
      [userId, isAdmin, pattern]
    ),
    query(
      `SELECT doc.id, doc.project_id AS "projectId", doc.title, doc.doc_type AS "docType", doc.updated_at AS "updatedAt"
         FROM public.tw_documents doc
         JOIN public.tw_projects p ON p.id = doc.project_id
         LEFT JOIN public.tw_project_members pm ON pm.project_id = p.id AND pm.user_id = $1
        WHERE doc.deleted_at IS NULL AND p.deleted_at IS NULL
          AND ($2 OR p.owner_id = $1 OR pm.user_id IS NOT NULL)
          AND (doc.title ILIKE $3 OR coalesce(doc.description, '') ILIKE $3)
        LIMIT 10`,
      [userId, isAdmin, pattern]
    ),
  ]);

  sendOk(res, {
    workspaces: workspaces.rows,
    projects: projects.rows,
    diagrams: diagrams.rows,
    documents: documents.rows,
  });
});

export default router;
