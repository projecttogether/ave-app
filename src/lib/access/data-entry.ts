import { sql, type SQLWrapper } from 'drizzle-orm'
import type { OperatingTransaction } from '@/lib/operating-data/write'

/** Whether the current actor may enter data for a site, or for the organization
 * itself without a site. The database policy lets admins write everywhere, but
 * admins only view data in the entry forms. */
export function dataEntryAllowed(organizationId: string | SQLWrapper, subOrganizationId: string | SQLWrapper | null) {
  return sql<boolean>`(app_private.can_write(${organizationId}::uuid, ${subOrganizationId}::uuid)
    AND NOT app_private.has_role(ARRAY['admin', 'super_admin']))`
}

export async function canEnterData(executor: Pick<OperatingTransaction, 'execute'>, organizationId: string, subOrganizationId?: string) {
  const result = await executor.execute(sql`SELECT ${dataEntryAllowed(organizationId, subOrganizationId ?? null)} AS allowed`)
  return Boolean(result.rows[0]?.allowed)
}
