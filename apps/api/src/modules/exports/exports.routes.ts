import { Router } from 'express';
import { ZipArchive } from 'archiver';
import { query } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { Errors } from '../../utils/errors.js';
import { assertProjectAccess } from '../projects/projectAccess.js';

const router = Router();
router.use(requireAuth);

router.get('/diagram/:id/excalidraw', async (req: AuthenticatedRequest, res) => {
  const diagramId = String(req.params.id);
  const rowRes = await query<{
    project_id: string;
    title: string;
    scene_json: Record<string, unknown>;
  }>(
    'SELECT project_id, title, scene_json FROM public.tw_diagrams WHERE id = $1 AND deleted_at IS NULL',
    [diagramId]
  );
  const diagram = rowRes.rows[0];
  if (!diagram) throw Errors.notFound('Diagrama no encontrado.');

  await assertProjectAccess(diagram.project_id, req.user!.sub, req.user!.roles, 'VIEW');
  const safeName = diagram.title.replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/g, '_').trim() || 'diagrama';

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeName)}.excalidraw"`);
  res.send(JSON.stringify(diagram.scene_json, null, 2));
});

router.get('/project/:id/archive', async (req: AuthenticatedRequest, res) => {
  const projectId = String(req.params.id);
  await assertProjectAccess(projectId, req.user!.sub, req.user!.roles, 'VIEW');

  const projectRes = await query<{ name: string; description: string | null }>(
    'SELECT name, description FROM public.tw_projects WHERE id = $1 AND deleted_at IS NULL',
    [projectId]
  );
  const project = projectRes.rows[0];
  if (!project) throw Errors.notFound('Proyecto no encontrado.');

  const diagramsRes = await query<{
    id: string;
    title: string;
    diagram_type: string;
    current_version_no: number;
    scene_json: Record<string, unknown>;
  }>(
    `SELECT id, title, diagram_type, current_version_no, scene_json
       FROM public.tw_diagrams
      WHERE project_id = $1 AND deleted_at IS NULL
      ORDER BY title`,
    [projectId]
  );

  const docsRes = await query(
    `SELECT id, title, doc_type AS "docType", description, external_url AS "externalUrl"
       FROM public.tw_documents
      WHERE project_id = $1 AND deleted_at IS NULL`,
    [projectId]
  );

  const safeName = project.name.replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/g, '_').trim() || 'proyecto';
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeName)}.zip"`);

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.pipe(res);

  archive.append(
    JSON.stringify(
      {
        exportedFrom: 'Teddy Workspace',
        exportedAt: new Date().toISOString(),
        project,
        diagramCount: diagramsRes.rows.length,
        documents: docsRes.rows,
      },
      null,
      2
    ),
    { name: 'manifest.json' }
  );

  for (const d of diagramsRes.rows) {
    const fileTitle = d.title.replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/g, '_').trim() || d.id;
    archive.append(JSON.stringify(d.scene_json, null, 2), {
      name: `diagramas/${fileTitle}.excalidraw`,
    });
  }

  await archive.finalize();
});

export default router;
