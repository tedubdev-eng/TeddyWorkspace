import pg from 'pg';
import { env } from '../config/env.js';
import { Errors } from '../utils/errors.js';

const { Pool } = pg;

let pool: pg.Pool | null = null;

export function getPool(): pg.Pool {
  if (!env.isDatabaseConfigured) {
    throw Errors.dbUnconfigured();
  }
  if (!pool) {
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: env.DATABASE_POOL_MAX,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: env.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
    });
    pool.on('error', (err) => {
      console.error('[DB Pool Error]', err.message);
    });
  }
  return pool;
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<pg.QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDatabaseHealth(): Promise<'connected' | 'unconfigured' | 'error'> {
  if (!env.isDatabaseConfigured) return 'unconfigured';
  try {
    await getPool().query('SELECT 1');
    return 'connected';
  } catch {
    return 'error';
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
