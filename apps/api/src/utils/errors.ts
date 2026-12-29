export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const Errors = {
  badRequest: (message: string, details?: unknown) =>
    new AppError(400, 'BAD_REQUEST', message, details),
  unauthorized: (message = 'Sesión no válida o expirada.') =>
    new AppError(401, 'UNAUTHORIZED', message),
  forbidden: (message = 'No tienes permisos para realizar esta acción.') =>
    new AppError(403, 'FORBIDDEN', message),
  notFound: (message = 'Recurso no encontrado.') =>
    new AppError(404, 'NOT_FOUND', message),
  conflict: (message: string, code = 'CONFLICT', details?: unknown) =>
    new AppError(409, code, message, details),
  dbUnconfigured: () =>
    new AppError(
      503,
      'DATABASE_NOT_CONFIGURED',
      'La conexión con Supabase (PostgreSQL) aún no está configurada. Define DATABASE_URL en apps/api/.env.'
    ),
  jwtUnconfigured: () =>
    new AppError(
      503,
      'AUTH_NOT_CONFIGURED',
      'Los secretos JWT no están configurados. Define JWT_ACCESS_SECRET y JWT_REFRESH_SECRET (mín. 32 caracteres) en apps/api/.env.'
    ),
};
