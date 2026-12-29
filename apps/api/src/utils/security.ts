import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { RoleCode, PermissionCode } from '@teddy/shared';
import { env } from '../config/env.js';
import { Errors } from './errors.js';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  roles: RoleCode[];
  permissions: PermissionCode[];
}

export function sha256(value: string | Buffer): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function signAccessToken(payload: AccessTokenPayload): string {
  if (!env.isJwtConfigured) {
    throw Errors.jwtUnconfigured();
  }
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  if (!env.isJwtConfigured) {
    throw Errors.jwtUnconfigured();
  }
  try {
    return jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
    }) as AccessTokenPayload;
  } catch {
    throw Errors.unauthorized('Token de acceso inválido o expirado.');
  }
}

export function generateRefreshToken(): { raw: string; hash: string; expiresAt: Date } {
  const raw = crypto.randomBytes(48).toString('base64url');
  const hash = sha256(raw);
  const days = parseDurationDays(env.JWT_REFRESH_EXPIRES_IN, 7);
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return { raw, hash, expiresAt };
}

function parseDurationDays(input: string, fallback: number): number {
  const match = /^(\d+)([dhm])$/.exec(input.trim());
  if (!match) return fallback;
  const amount = Number(match[1]);
  const unit = match[2];
  if (unit === 'd') return amount;
  if (unit === 'h') return amount / 24;
  return amount / (24 * 60);
}
