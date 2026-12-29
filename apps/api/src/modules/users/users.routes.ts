import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS } from '@teddy/shared';
import { query, withTransaction } from '../../db/pool.js';
import { requireAuth, requirePermission, type AuthenticatedRequest } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';
import { getClientIp, sendOk } from '../../utils/http.js';
import { hashPassword } from '../../utils/security.js';
import { recordAudit } from '../audit/audit.service.js';

const router = Router();
router.use(requireAuth);

const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.email().max(180),
  password: z.string().min(8).max(128),
  roleCode: z.enum(['ADMIN', 'EDITOR', 'VIEWER']).default('EDITOR'),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  isActive: z.boolean().optional(),
  roleCode: z.enum(['ADMIN', 'EDITOR', 'VIEWER']).optional(),
});

router.get('/roles', async (_req, res) => {
  const roles = await query<{
    id: string;
    code: string;
    name: string;
    description: string | null;
  }>('SELECT id, code, name, description FROM public.tw_roles ORDER BY code');
  sendOk(res, roles.rows);
});

router.get('/audit/logs', requirePermission(PERMISSIONS.AUDIT_READ), async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit ?? 50), 1), 200);
  const logs = await query(
    `SELECT id, user_id AS "userId", user_email AS "userEmail", action_code AS "actionCode",
            entity_type AS "entityType", entity_id AS "entityId", ip_address AS "ipAddress",
            meta_json AS "metaJson", created_at AS "createdAt"
       FROM public.tw_audit_logs
      ORDER BY created_at DESC
      LIMIT $1`,
    [limit]
  );
  sendOk(res, logs.rows);
});

router.get('/', requirePermission(PERMISSIONS.USERS_READ), async (_req, res) => {
  const rows = await query<{
    id: string;
    email: string;
    full_name: string;
    is_active: boolean;
    last_login_at: Date | null;
    created_at: Date;
    roles: string[];
  }>(
    `SELECT u.id, u.email, u.full_name, u.is_active, u.last_login_at, u.created_at,
            coalesce(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM public.tw_users u
       LEFT JOIN public.tw_user_roles ur ON ur.user_id = u.id
       LEFT JOIN public.tw_roles r ON r.id = ur.role_id
      GROUP BY u.id
      ORDER BY u.created_at DESC`
  );
  sendOk(
    res,
    rows.rows.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.full_name,
      isActive: u.is_active,
      roles: u.roles,
      lastLoginAt: u.last_login_at ? u.last_login_at.toISOString() : null,
      createdAt: u.created_at.toISOString(),
    }))
  );
});

router.post(
  '/',
  requirePermission(PERMISSIONS.USERS_WRITE),
  validateBody(createUserSchema),
  async (req: AuthenticatedRequest, res) => {
    const { fullName, email, password, roleCode } = req.body as z.infer<typeof createUserSchema>;
    const normalizedEmail = email.toLowerCase();
    const passwordHash = await hashPassword(password);

    const userId = await withTransaction(async (client) => {
      const exists = await client.query('SELECT id FROM public.tw_users WHERE lower(email) = $1', [
        normalizedEmail,
      ]);
      if (exists.rowCount && exists.rowCount > 0) {
        throw Errors.conflict('Ya existe un usuario con ese correo.', 'EMAIL_IN_USE');
      }
      const created = await client.query<{ id: string }>(
        `INSERT INTO public.tw_users (email, full_name, password_hash)
         VALUES ($1, $2, $3) RETURNING id`,
        [normalizedEmail, fullName, passwordHash]
      );
      const id = created.rows[0].id;
      const roleRes = await client.query<{ id: string }>('SELECT id FROM public.tw_roles WHERE code = $1', [
        roleCode,
      ]);
      if (roleRes.rows[0]) {
        await client.query(
          'INSERT INTO public.tw_user_roles (user_id, role_id, assigned_by) VALUES ($1, $2, $3)',
          [id, roleRes.rows[0].id, req.user!.sub]
        );
      }
      await client.query('INSERT INTO public.tw_user_settings (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
      return id;
    });

    await recordAudit({
      userId: req.user!.sub,
      userEmail: req.user!.email,
      actionCode: 'USER_CREATED',
      entityType: 'USER',
      entityId: userId,
      ipAddress: getClientIp(req),
      meta: { roleCode, email: normalizedEmail },
    });

    sendOk(res, { id: userId, email: normalizedEmail, fullName, roleCode }, 201);
  }
);

router.patch(
  '/:id',
  requirePermission(PERMISSIONS.USERS_WRITE),
  validateBody(updateUserSchema),
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const { fullName, isActive, roleCode } = req.body as z.infer<typeof updateUserSchema>;

    await withTransaction(async (client) => {
      if (fullName !== undefined || isActive !== undefined) {
        const result = await client.query(
          `UPDATE public.tw_users
              SET full_name = coalesce($2, full_name),
                  is_active = coalesce($3, is_active)
            WHERE id = $1
            RETURNING id`,
          [id, fullName ?? null, isActive ?? null]
        );
        if (!result.rowCount) throw Errors.notFound('Usuario no encontrado.');
      }

      if (roleCode) {
        const roleRes = await client.query<{ id: string }>('SELECT id FROM public.tw_roles WHERE code = $1', [
          roleCode,
        ]);
        if (!roleRes.rows[0]) throw Errors.badRequest('Rol inválido.');
        await client.query('DELETE FROM public.tw_user_roles WHERE user_id = $1', [id]);
        await client.query(
          'INSERT INTO public.tw_user_roles (user_id, role_id, assigned_by) VALUES ($1, $2, $3)',
          [id, roleRes.rows[0].id, req.user!.sub]
        );
      }
    });

    await recordAudit({
      userId: req.user!.sub,
      userEmail: req.user!.email,
      actionCode: 'USER_UPDATED',
      entityType: 'USER',
      entityId: id,
      ipAddress: getClientIp(req),
      meta: { fullName, isActive, roleCode },
    });

    sendOk(res, { id, updated: true });
  }
);

export default router;
