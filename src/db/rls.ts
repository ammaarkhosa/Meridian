import "server-only";

import { sql } from "drizzle-orm";

import { db, type Transaction } from "./index";

export interface TenantRlsContext {
  organizationId: string;
  userId?: string | null;
}

/**
 * Runs a Drizzle transaction with transaction-local PostgreSQL RLS session variables
 * (`app.current_org_id` and `app.current_user_id`). Using `set_config(..., true)` binds
 * the tenant context strictly to the active transaction so pooled connections never leak
 * context across requests.
 */
export async function withTenantRlsContext<T>(
  context: TenantRlsContext,
  callback: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('app.current_org_id', ${context.organizationId}, true), set_config('app.current_user_id', ${context.userId ?? ""}, true)`,
    );
    return callback(tx);
  });
}
