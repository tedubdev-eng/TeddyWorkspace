import type { NextFunction, Request, Response } from 'express';
import type { PermissionCode } from '@teddy/shared';
import { Errors } from '../utils/errors.js';
import { verifyAccessToken, type AccessTokenPayload } from '../utils/security.js';

export interface AuthenticatedRequest extends Request {
  user?: AccessTokenPayload;
}

export function requireAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(Errors.unauthorized('Se requiere autenticación.'));
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    next(Errors.unauthorized('Token vacío.'));
    return;
  }
  try {
    req.user = verifyAccessToken(token);
    next();
  } catch (err) {
    next(err);
  }
}

export function requirePermission(...required: PermissionCode[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      next(Errors.unauthorized());
      return;
    }
    const isAdmin = user.roles.includes('ADMIN');
    if (isAdmin) {
      next();
      return;
    }
    const hasAll = required.every((perm) => user.permissions.includes(perm));
    if (!hasAll) {
      next(Errors.forbidden('No cuentas con los permisos necesarios.'));
      return;
    }
    next();
  };
}
