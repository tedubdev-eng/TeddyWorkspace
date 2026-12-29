import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { Errors } from '../utils/errors.js';

export function validateBody<T>(schema: ZodType<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      next(
        Errors.badRequest('Datos de entrada inválidos.', {
          issues: result.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        })
      );
      return;
    }
    req.body = result.data;
    next();
  };
}
