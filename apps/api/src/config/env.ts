import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const isServerless = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);

let apiBaseDir = process.cwd();
if (!isServerless && typeof import.meta?.url === 'string') {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  apiBaseDir = path.resolve(__dirname, '../..');
  dotenv.config({ path: path.resolve(apiBaseDir, '.env') });
}

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default(isServerless ? 'production' : 'development'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().default(''),
  DATABASE_SSL: z
    .string()
    .default('true')
    .transform((v) => v.toLowerCase() !== 'false'),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
  JWT_ACCESS_SECRET: z.string().default(''),
  JWT_REFRESH_SECRET: z.string().default(''),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  STORAGE_ROOT: z.string().default('../../storage'),
  MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(200).default(25),
  SUPABASE_URL: z.string().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().default(''),
  SUPABASE_STORAGE_BUCKET: z.string().default('teddy-workspace-files'),
  ALLOW_SELF_REGISTRATION: z
    .string()
    .default('true')
    .transform((v) => v.toLowerCase() !== 'false'),
});

const parsed = envSchema.parse(process.env);

export const env = {
  ...parsed,
  corsOrigins: parsed.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean),
  storageRootAbs: path.resolve(apiBaseDir, parsed.STORAGE_ROOT),
  isDatabaseConfigured: parsed.DATABASE_URL.trim().length > 0,
  isSupabaseStorageConfigured:
    parsed.SUPABASE_URL.trim().length > 0 && parsed.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0,
  isJwtConfigured:
    parsed.JWT_ACCESS_SECRET.trim().length >= 32 &&
    parsed.JWT_REFRESH_SECRET.trim().length >= 32,
};
