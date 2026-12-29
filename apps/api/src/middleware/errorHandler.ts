import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { ApiResponse } from '@teddy/shared';
import { AppError } from '../utils/errors.js';

export function attachRequestId(_req: Request, res: Response, next: NextFunction): void {
  const requestId = crypto.randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

export function notFoundHandler(_req: Request, res: Response): void {
  const requestId = (res.locals.requestId as string | undefined) ?? 'unknown';
  const payload: ApiResponse<null> = {
    ok: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: 'El recurso solicitado no existe.',
    },
    meta: { requestId },
  };
  res.status(404).json(payload);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = (res.locals.requestId as string | undefined) ?? 'unknown';

  if (err instanceof AppError) {
    const payload: ApiResponse<null> = {
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
      meta: { requestId },
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  // Errores de Multer (tamaño, campo inválido)
  if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'LIMIT_FILE_SIZE') {
    const payload: ApiResponse<null> = {
      ok: false,
      error: {
        code: 'FILE_TOO_LARGE',
        message: 'El archivo excede el tamaño máximo permitido.',
      },
      meta: { requestId },
    };
    res.status(413).json(payload);
    return;
  }

  const pgErr = err as { code?: string; message?: string };
  if (pgErr?.code === '23505') {
    res.status(409).json({
      ok: false,
      error: { code: 'DUPLICATE_ENTRY', message: 'El registro ya existe.' },
      meta: { requestId },
    });
    return;
  }
  if (pgErr?.code === '22P02') {
    res.status(400).json({
      ok: false,
      error: { code: 'INVALID_IDENTIFIER', message: 'Identificador o formato inválido.' },
      meta: { requestId },
    });
    return;
  }

  console.error(`[API Error ${requestId}]`, err);
  const payload: ApiResponse<null> = {
    ok: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Ocurrió un error interno en el servidor.',
    },
    meta: { requestId },
  };
  res.status(500).json(payload);
}
