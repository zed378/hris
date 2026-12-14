import type { TenantClient } from '@hrms/db';

export async function selfAndDirectReports(tx: TenantClient, tenantId: string, email: string, includeTeam: boolean) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    WITH me AS (
      SELECT id FROM employee.employees WHERE tenant_id = ${tenantId}::uuid AND email = ${email} LIMIT 1
    )
    SELECT id FROM me
    UNION ALL
    SELECT e.employee_id FROM employee.employments e JOIN me ON e.manager_id = me.id
    WHERE ${includeTeam} AND e.tenant_id = ${tenantId}::uuid AND e.effective_to IS NULL`;
  return rows.map(({ id }) => id);
}
