import type { AccessLevel, RoleCode } from '@teddy/shared';
import { query } from '../../db/pool.js';
import { Errors } from '../../utils/errors.js';

const RANK: Record<AccessLevel, number> = {
  VIEW: 1,
  EDIT: 2,
  ADMIN: 3,
};

export async function getProjectAccessLevel(
  projectId: string,
  userId: string,
  roles: RoleCode[]
): Promise<AccessLevel | null> {
  const result = await query<{ owner_id: string; member_level: AccessLevel | null }>(
    `SELECT p.owner_id, pm.access_level AS member_level
       FROM public.tw_projects p
       LEFT JOIN public.tw_project_members pm
         ON pm.project_id = p.id AND pm.user_id = $2
      WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [projectId, userId]
  );

  const row = result.rows[0];
  if (!row) return null;
  if (roles.includes('ADMIN') || row.owner_id === userId) return 'ADMIN';
  return row.member_level;
}

export async function assertProjectAccess(
  projectId: string,
  userId: string,
  roles: RoleCode[],
  required: AccessLevel
): Promise<AccessLevel> {
  const level = await getProjectAccessLevel(projectId, userId, roles);
  if (!level) {
    throw Errors.notFound('Proyecto no encontrado o sin acceso.');
  }
  if (RANK[level] < RANK[required]) {
    throw Errors.forbidden('No tienes permisos suficientes en este proyecto.');
  }
  return level;
}
