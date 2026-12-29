import { Router } from 'express';
import {
  loginSchema,
  registerSchema,
  type PermissionCode,
  type RoleCode,
  type UserSummary,
} from '@teddy/shared';
import { env } from '../../config/env.js';
import { query, withTransaction } from '../../db/pool.js';
import { requireAuth, type AuthenticatedRequest } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';
import { getClientIp, sendOk } from '../../utils/http.js';
import {
  generateRefreshToken,
  hashPassword,
  sha256,
  signAccessToken,
  verifyPassword,
} from '../../utils/security.js';
import { recordAudit } from '../audit/audit.service.js';

const router = Router();
const REFRESH_COOKIE = 'tw_refresh_token';

function setRefreshCookie(res: Parameters<typeof sendOk>[0], rawToken: string, expiresAt: Date): void {
  res.cookie(REFRESH_COOKIE, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/api/v1/auth',
    expires: expiresAt,
  });
}

async function loadUserSummary(userId: string): Promise<UserSummary> {
  const userRes = await query<{
    id: string;
    email: string;
    full_name: string;
    avatar_url: string | null;
    is_active: boolean;
    created_at: Date;
    last_login_at: Date | null;
  }>(
    `SELECT id, email, full_name, avatar_url, is_active, created_at, last_login_at
       FROM public.tw_users
      WHERE id = $1`,
    [userId]
  );

  const user = userRes.rows[0];
  if (!user) throw Errors.notFound('Usuario no encontrado.');

  const rolesRes = await query<{ code: RoleCode }>(
    `SELECT r.code
       FROM public.tw_user_roles ur
       JOIN public.tw_roles r ON r.id = ur.role_id
      WHERE ur.user_id = $1`,
    [userId]
  );

  const permsRes = await query<{ code: PermissionCode }>(
    `SELECT DISTINCT p.code
       FROM public.tw_user_roles ur
       JOIN public.tw_role_permissions rp ON rp.role_id = ur.role_id
       JOIN public.tw_permissions p ON p.id = rp.permission_id
      WHERE ur.user_id = $1`,
    [userId]
  );

  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    avatarUrl: user.avatar_url,
    isActive: user.is_active,
    roles: rolesRes.rows.map((r) => r.code),
    permissions: permsRes.rows.map((p) => p.code),
    createdAt: user.created_at.toISOString(),
    lastLoginAt: user.last_login_at ? user.last_login_at.toISOString() : null,
  };
}

router.post('/register', validateBody(registerSchema), async (req, res) => {
  if (!env.ALLOW_SELF_REGISTRATION) {
    throw Errors.forbidden('El registro público está deshabilitado.');
  }
  if (!env.isJwtConfigured) {
    throw Errors.jwtUnconfigured();
  }

  const { fullName, email, password } = req.body as {
    fullName: string;
    email: string;
    password: string;
  };
  const normalizedEmail = email.toLowerCase();
  const passwordHash = await hashPassword(password);

  const createdUserId = await withTransaction(async (client) => {
    const exists = await client.query('SELECT id FROM public.tw_users WHERE lower(email) = $1', [
      normalizedEmail,
    ]);
    if (exists.rowCount && exists.rowCount > 0) {
      throw Errors.conflict('Ya existe una cuenta con ese correo electrónico.', 'EMAIL_IN_USE');
    }

    // El primer usuario registrado asume ADMIN; los siguientes EDITOR.
    const countRes = await client.query<{ total: string }>('SELECT count(*)::text AS total FROM public.tw_users');
    const isFirstUser = Number(countRes.rows[0]?.total ?? '0') === 0;
    const roleCode = isFirstUser ? 'ADMIN' : 'EDITOR';

    const insertUser = await client.query<{ id: string }>(
      `INSERT INTO public.tw_users (email, full_name, password_hash, last_login_at)
       VALUES ($1, $2, $3, timezone('utc', now()))
       RETURNING id`,
      [normalizedEmail, fullName, passwordHash]
    );
    const newUserId = insertUser.rows[0].id;

    const roleRes = await client.query<{ id: string }>('SELECT id FROM public.tw_roles WHERE code = $1', [
      roleCode,
    ]);
    if (roleRes.rows[0]) {
      await client.query(
        'INSERT INTO public.tw_user_roles (user_id, role_id) VALUES ($1, $2)',
        [newUserId, roleRes.rows[0].id]
      );
    }

    await client.query(
      'INSERT INTO public.tw_user_settings (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
      [newUserId]
    );

    return newUserId;
  });

  const user = await loadUserSummary(createdUserId);
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    roles: user.roles,
    permissions: user.permissions,
  });

  const refresh = generateRefreshToken();
  await query(
    `INSERT INTO public.tw_sessions (user_id, refresh_token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [user.id, refresh.hash, getClientIp(req), String(req.headers['user-agent'] ?? '').slice(0, 390), refresh.expiresAt]
  );

  setRefreshCookie(res, refresh.raw, refresh.expiresAt);
  await recordAudit({
    userId: user.id,
    userEmail: user.email,
    actionCode: 'AUTH_REGISTER',
    entityType: 'USER',
    entityId: user.id,
    ipAddress: getClientIp(req),
    correlationId: res.locals.requestId as string,
  });

  sendOk(res, { accessToken, user }, 201);
});

router.post('/login', validateBody(loginSchema), async (req, res) => {
  if (!env.isJwtConfigured) {
    throw Errors.jwtUnconfigured();
  }

  const { email, password } = req.body as { email: string; password: string };
  const normalizedEmail = email.toLowerCase();

  const userRes = await query<{
    id: string;
    email: string;
    password_hash: string;
    is_active: boolean;
    failed_attempts: number;
    locked_until: Date | null;
  }>(
    `SELECT id, email, password_hash, is_active, failed_attempts, locked_until
       FROM public.tw_users
      WHERE lower(email) = $1`,
    [normalizedEmail]
  );

  const row = userRes.rows[0];
  if (!row || !row.is_active) {
    throw Errors.unauthorized('Credenciales inválidas.');
  }

  if (row.locked_until && row.locked_until.getTime() > Date.now()) {
    throw Errors.unauthorized('Cuenta bloqueada temporalmente por múltiples intentos fallidos.');
  }

  const valid = await verifyPassword(password, row.password_hash);
  if (!valid) {
    const nextAttempts = row.failed_attempts + 1;
    const lockClause =
      nextAttempts >= 5 ? `locked_until = timezone('utc', now()) + interval '15 minutes',` : '';
    await query(
      `UPDATE public.tw_users SET ${lockClause} failed_attempts = $2 WHERE id = $1`,
      [row.id, nextAttempts]
    );
    await recordAudit({
      userId: row.id,
      userEmail: row.email,
      actionCode: 'AUTH_LOGIN_FAILED',
      entityType: 'USER',
      entityId: row.id,
      ipAddress: getClientIp(req),
      meta: { attempts: nextAttempts },
    });
    throw Errors.unauthorized('Credenciales inválidas.');
  }

  await query(
    `UPDATE public.tw_users
        SET failed_attempts = 0, locked_until = NULL, last_login_at = timezone('utc', now())
      WHERE id = $1`,
    [row.id]
  );

  const user = await loadUserSummary(row.id);
  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    roles: user.roles,
    permissions: user.permissions,
  });

  const refresh = generateRefreshToken();
  await query(
    `INSERT INTO public.tw_sessions (user_id, refresh_token_hash, ip_address, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [user.id, refresh.hash, getClientIp(req), String(req.headers['user-agent'] ?? '').slice(0, 390), refresh.expiresAt]
  );

  setRefreshCookie(res, refresh.raw, refresh.expiresAt);
  await recordAudit({
    userId: user.id,
    userEmail: user.email,
    actionCode: 'AUTH_LOGIN',
    entityType: 'USER',
    entityId: user.id,
    ipAddress: getClientIp(req),
    correlationId: res.locals.requestId as string,
  });

  sendOk(res, { accessToken, user });
});

router.post('/refresh', async (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (!rawToken) {
    throw Errors.unauthorized('No hay sesión activa.');
  }

  const hash = sha256(rawToken);
  const sessionRes = await query<{
    id: string;
    user_id: string;
    expires_at: Date;
    revoked_at: Date | null;
  }>(
    `SELECT id, user_id, expires_at, revoked_at
       FROM public.tw_sessions
      WHERE refresh_token_hash = $1`,
    [hash]
  );

  const session = sessionRes.rows[0];
  if (!session || session.revoked_at || session.expires_at.getTime() < Date.now()) {
    res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
    throw Errors.unauthorized('La sesión expiró. Inicia sesión nuevamente.');
  }

  // Rotación segura de refresh token
  const nextRefresh = generateRefreshToken();
  await withTransaction(async (client) => {
    await client.query(
      "UPDATE public.tw_sessions SET revoked_at = timezone('utc', now()) WHERE id = $1",
      [session.id]
    );
    await client.query(
      `INSERT INTO public.tw_sessions (user_id, refresh_token_hash, ip_address, user_agent, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        session.user_id,
        nextRefresh.hash,
        getClientIp(req),
        String(req.headers['user-agent'] ?? '').slice(0, 390),
        nextRefresh.expiresAt,
      ]
    );
  });

  const user = await loadUserSummary(session.user_id);
  if (!user.isActive) {
    throw Errors.unauthorized('La cuenta se encuentra desactivada.');
  }

  const accessToken = signAccessToken({
    sub: user.id,
    email: user.email,
    roles: user.roles,
    permissions: user.permissions,
  });

  setRefreshCookie(res, nextRefresh.raw, nextRefresh.expiresAt);
  sendOk(res, { accessToken, user });
});

router.post('/logout', async (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (rawToken && env.isDatabaseConfigured) {
    const hash = sha256(rawToken);
    await query(
      "UPDATE public.tw_sessions SET revoked_at = timezone('utc', now()) WHERE refresh_token_hash = $1 AND revoked_at IS NULL",
      [hash]
    );
  }
  res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
  sendOk(res, { loggedOut: true });
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = await loadUserSummary(req.user!.sub);
  sendOk(res, user);
});

export default router;
