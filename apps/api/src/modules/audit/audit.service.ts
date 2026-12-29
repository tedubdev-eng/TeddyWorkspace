import { query } from '../../db/pool.js';

export interface AuditEventInput {
  userId?: string | null;
  userEmail?: string | null;
  actionCode: string;
  entityType?: string | null;
  entityId?: string | null;
  ipAddress?: string | null;
  correlationId?: string | null;
  meta?: Record<string, unknown>;
}

export async function recordAudit(input: AuditEventInput): Promise<void> {
  try {
    await query(
      `INSERT INTO public.tw_audit_logs
         (user_id, user_email, action_code, entity_type, entity_id, ip_address, correlation_id, meta_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        input.userId ?? null,
        input.userEmail ?? null,
        input.actionCode,
        input.entityType ?? null,
        input.entityId ?? null,
        input.ipAddress ?? null,
        input.correlationId ?? null,
        JSON.stringify(input.meta ?? {}),
      ]
    );
  } catch (err) {
    console.error('[Audit Write Error]', (err as Error).message);
  }
}
