import type { Request, Response } from 'express';
import type { ApiMeta, ApiResponse } from '@teddy/shared';

export function sendOk<T>(res: Response, data: T, statusCode = 200, meta?: Partial<ApiMeta>): void {
  const requestId = (res.locals.requestId as string | undefined) ?? 'unknown';
  const payload: ApiResponse<T> = {
    ok: true,
    data,
    meta: { requestId, ...meta },
  };
  res.status(statusCode).json(payload);
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
