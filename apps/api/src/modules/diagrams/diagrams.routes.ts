import { Router } from 'express';
import { z } from 'zod';
import {
  diagramCreateSchema,
  diagramSaveSceneSchema,
  elementDocUpsertSchema,
} from '@teddy/shared';
import { query, withTransaction } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';
import { getClientIp, sendOk } from '../../utils/http.js';
import { sha256 } from '../../utils/security.js';
import { recordAudit } from '../audit/audit.service.js';
import { assertProjectAccess } from '../projects/projectAccess.js';

const router = Router();
router.use(requireAuth);

async function getDiagramProjectId(diagramId: string): Promise<string> {
  const res = await query<{ project_id: string }>(
    'SELECT project_id FROM public.tw_diagrams WHERE id = $1 AND deleted_at IS NULL',
    [diagramId]
  );
  if (!res.rows[0]) throw Errors.notFound('Diagrama no encontrado.');
  return res.rows[0].project_id;
}

router.get('/', async (req: AuthenticatedRequest, res) => {
  const projectId = req.query.projectId ? String(req.query.projectId) : null;
  const userId = req.user!.sub;
  const isAdmin = req.user!.roles.includes('ADMIN');

  if (projectId) {
    await assertProjectAccess(projectId, userId, req.user!.roles, 'VIEW');
  }

  const rows = await query(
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
        AND ($3::uuid IS NULL OR d.project_id = $3::uuid)
      ORDER BY d.updated_at DESC`,
    [userId, isAdmin, projectId]
  );

  sendOk(res, rows.rows);
});

router.post('/', validateBody(diagramCreateSchema), async (req: AuthenticatedRequest, res) => {
  const { projectId, title, description, diagramType, templateId, sceneJson } = req.body as z.infer<
    typeof diagramCreateSchema
  >;
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'EDIT');

  let initialScene: Record<string, unknown> = sceneJson ?? {
    type: 'excalidraw',
    version: 2,
    source: 'teddy-workspace',
    elements: [],
    appState: { viewBackgroundColor: '#ffffff' },
  };

  if (templateId) {
    const tpl = await query<{ scene_json: Record<string, unknown> }>(
      'SELECT scene_json FROM public.tw_diagram_templates WHERE id = $1',
      [templateId]
    );
    if (tpl.rows[0]) {
      initialScene = tpl.rows[0].scene_json;
    }
  }

  const contentHash = sha256(JSON.stringify(initialScene));
  const inserted = await withTransaction(async (client) => {
    const row = await client.query(
      `INSERT INTO public.tw_diagrams
         (project_id, title, description, diagram_type, scene_json, app_state_json, content_hash, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5::jsonb, coalesce($6::jsonb, '{}'::jsonb), $7, $8, $8)
       RETURNING id, project_id AS "projectId", title, description, diagram_type AS "diagramType",
                 current_version_no AS "currentVersionNo", created_at AS "createdAt", updated_at AS "updatedAt"`,
      [
        projectId,
        title,
        description ?? null,
        diagramType,
        JSON.stringify(initialScene),
        JSON.stringify(initialScene.appState ?? {}),
        contentHash,
        req.user!.sub,
      ]
    );
    const created = row.rows[0];

    await client.query(
      `INSERT INTO public.tw_diagram_versions
         (diagram_id, version_no, scene_json, app_state_json, content_hash, snapshot_note, created_by)
       VALUES ($1, 1, $2::jsonb, coalesce($3::jsonb, '{}'::jsonb), $4, 'Versión inicial', $5)`,
      [
        created.id,
        JSON.stringify(initialScene),
        JSON.stringify(initialScene.appState ?? {}),
        contentHash,
        req.user!.sub,
      ]
    );
    return created;
  });

  await recordAudit({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    actionCode: 'DIAGRAM_CREATED',
    entityType: 'DIAGRAM',
    entityId: inserted.id,
    ipAddress: getClientIp(req),
    meta: { projectId, title, diagramType },
  });

  sendOk(res, { ...inserted, isFavorite: false, accessLevel: 'EDIT' }, 201);
});

router.get('/:id', async (req: AuthenticatedRequest, res) => {
  const diagramId = String(req.params.id);
  const projectId = await getDiagramProjectId(diagramId);
  const accessLevel = await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'VIEW');

  const rowRes = await query(
    `SELECT d.id, d.project_id AS "projectId", p.name AS "projectName",
            p.workspace_id AS "workspaceId", w.name AS "workspaceName",
            d.title, d.description, d.diagram_type AS "diagramType",
            d.scene_json AS "sceneJson", d.app_state_json AS "appStateJson",
            d.content_hash AS "contentHash", d.current_version_no AS "currentVersionNo",
            d.last_session_id AS "lastSessionId",
            (f.entity_id IS NOT NULL) AS "isFavorite",
            d.created_at AS "createdAt", d.updated_at AS "updatedAt",
            u.full_name AS "updatedByName"
       FROM public.tw_diagrams d
       JOIN public.tw_projects p ON p.id = d.project_id
       JOIN public.tw_workspaces w ON w.id = p.workspace_id
       LEFT JOIN public.tw_favorites f ON f.user_id = $2 AND f.entity_type = 'DIAGRAM' AND f.entity_id = d.id
       LEFT JOIN public.tw_users u ON u.id = d.updated_by
      WHERE d.id = $1 AND d.deleted_at IS NULL`,
    [diagramId, req.user!.sub]
  );

  const fileRefs = await query(
    `SELECT f.id AS "fileId", f.mime_type AS "mimeType", f.original_name AS "originalName"
       FROM public.tw_diagram_files df
       JOIN public.tw_files f ON f.id = df.file_id
      WHERE df.diagram_id = $1`,
    [diagramId]
  );

  sendOk(res, {
    ...rowRes.rows[0],
    accessLevel,
    fileRefs: fileRefs.rows,
  });
});

// Autosave y guardado manual mediante función PL/pgSQL tw_save_diagram_scene (concurrencia optimista)
router.put('/:id/scene', validateBody(diagramSaveSceneSchema), async (req: AuthenticatedRequest, res) => {
  const diagramId = String(req.params.id);
  const projectId = await getDiagramProjectId(diagramId);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'EDIT');

  const body = req.body as z.infer<typeof diagramSaveSceneSchema>;
  const computedHash = body.contentHash ?? sha256(JSON.stringify(body.sceneJson));

  const payload = {
    diagramId,
    userId: req.user!.sub,
    expectedVersionNo: body.expectedVersionNo,
    clientSessionId: body.clientSessionId,
    title: body.title ?? null,
    sceneJson: body.sceneJson,
    appStateJson: body.appStateJson ?? {},
    contentHash: computedHash,
    createSnapshot: body.createSnapshot ?? false,
    snapshotNote: body.snapshotNote ?? null,
  };

  const rpcRes = await query<{ result: { ok: boolean; code: string; message?: string; data?: unknown } }>(
    'SELECT public.tw_save_diagram_scene($1::jsonb) AS result',
    [JSON.stringify(payload)]
  );
  const out = rpcRes.rows[0].result;

  if (!out.ok) {
    if (out.code === 'CONFLICT_VERSION') {
      throw Errors.conflict(out.message ?? 'Conflicto de versión.', 'CONFLICT_VERSION', out.data);
    }
    throw Errors.notFound(out.message ?? 'Diagrama no encontrado.');
  }

  if (body.fileIds && body.fileIds.length > 0) {
    for (const fileId of body.fileIds) {
      await query(
        'INSERT INTO public.tw_diagram_files (diagram_id, file_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [diagramId, fileId]
      );
    }
  }

  if (body.createSnapshot) {
    await recordAudit({
      userId: req.user!.sub,
      userEmail: req.user!.email,
      actionCode: 'DIAGRAM_SNAPSHOT_SAVED',
      entityType: 'DIAGRAM',
      entityId: diagramId,
      ipAddress: getClientIp(req),
      meta: { note: body.snapshotNote ?? 'Guardado manual' },
    });
  }

  sendOk(res, { code: out.code, ...(out.data as Record<string, unknown>) });
});

router.get('/:id/versions', async (req: AuthenticatedRequest, res) => {
  const diagramId = String(req.params.id);
  const projectId = await getDiagramProjectId(diagramId);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'VIEW');

  const versions = await query(
    `SELECT v.id, v.diagram_id AS "diagramId", v.version_no AS "versionNo",
            v.snapshot_note AS "snapshotNote", v.content_hash AS "contentHash",
            v.created_by AS "createdBy", u.full_name AS "createdByName", v.created_at AS "createdAt"
       FROM public.tw_diagram_versions v
       LEFT JOIN public.tw_users u ON u.id = v.created_by
      WHERE v.diagram_id = $1
      ORDER BY v.version_no DESC
      LIMIT 100`,
    [diagramId]
  );
  sendOk(res, versions.rows);
});

router.post('/:id/versions/:versionId/restore', async (req: AuthenticatedRequest, res) => {
  const diagramId = String(req.params.id);
  const versionId = String(req.params.versionId);
  const projectId = await getDiagramProjectId(diagramId);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'EDIT');

  const rpcRes = await query<{ result: { ok: boolean; code: string; message?: string; data?: unknown } }>(
    'SELECT public.tw_restore_diagram_version($1::uuid, $2::uuid, $3::uuid) AS result',
    [diagramId, versionId, req.user!.sub]
  );
  const out = rpcRes.rows[0].result;
  if (!out.ok) throw Errors.notFound(out.message ?? 'No se pudo restaurar la versión.');

  await recordAudit({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    actionCode: 'DIAGRAM_VERSION_RESTORED',
    entityType: 'DIAGRAM',
    entityId: diagramId,
    ipAddress: getClientIp(req),
    meta: out.data as Record<string, unknown>,
  });

  sendOk(res, out.data);
});

router.get('/:id/element-docs', async (req: AuthenticatedRequest, res) => {
  const diagramId = String(req.params.id);
  const projectId = await getDiagramProjectId(diagramId);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'VIEW');

  const docs = await query(
    `SELECT id, diagram_id AS "diagramId", element_id AS "elementId",
            title, doc_markdown AS "docMarkdown", updated_at AS "updatedAt"
       FROM public.tw_diagram_element_docs
      WHERE diagram_id = $1
      ORDER BY updated_at DESC`,
    [diagramId]
  );
  sendOk(res, docs.rows);
});

router.put('/:id/element-docs', validateBody(elementDocUpsertSchema), async (req: AuthenticatedRequest, res) => {
  const diagramId = String(req.params.id);
  const projectId = await getDiagramProjectId(diagramId);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'EDIT');
  const { elementId, title, docMarkdown } = req.body as z.infer<typeof elementDocUpsertSchema>;

  const result = await query(
    `INSERT INTO public.tw_diagram_element_docs (diagram_id, element_id, title, doc_markdown, updated_by)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (diagram_id, element_id)
     DO UPDATE SET title = excluded.title, doc_markdown = excluded.doc_markdown, updated_by = excluded.updated_by
     RETURNING id, diagram_id AS "diagramId", element_id AS "elementId",
               title, doc_markdown AS "docMarkdown", updated_at AS "updatedAt"`,
    [diagramId, elementId, title, docMarkdown, req.user!.sub]
  );
  sendOk(res, result.rows[0]);
});

router.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const diagramId = String(req.params.id);
  const projectId = await getDiagramProjectId(diagramId);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'EDIT');

  await query(
    `UPDATE public.tw_diagrams SET deleted_at = timezone('utc', now()), deleted_by = $2 WHERE id = $1`,
    [diagramId, req.user!.sub]
  );
  await recordAudit({
    userId: req.user!.sub,
    userEmail: req.user!.email,
    actionCode: 'DIAGRAM_TRASHED',
    entityType: 'DIAGRAM',
    entityId: diagramId,
    ipAddress: getClientIp(req),
  });
  sendOk(res, { id: diagramId, deleted: true });
});

export default router;
