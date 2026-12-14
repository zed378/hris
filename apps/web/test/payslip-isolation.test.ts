import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { config as loadEnv } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

loadEnv({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../../.env'), quiet: true });

import { disconnectAll } from '@hrms/db';
import { disconnectRedis, resetAccessCache } from '@hrms/cache';
import { issueAccessToken } from '@hrms/core/auth';
import { GET as getPayslips } from '../src/app/api/payroll/payslips/route.ts';

const owner = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL']! }),
});

const PLAN = `payslip-isolation-${randomUUID()}`;
const TENANT_A = randomUUID();
const TENANT_B = randomUUID();
const TENANT_A_CODE = `t-ps-a-${TENANT_A.slice(0, 8)}`;
const TENANT_B_CODE = `t-ps-b-${TENANT_B.slice(0, 8)}`;

const A_STAFF_USER = randomUUID();
const A_PAYROLL_USER = randomUUID();
const B_STAFF_USER = randomUUID();
const A_STAFF_EMPLOYEE = randomUUID();
const A_PAYROLL_EMPLOYEE = randomUUID();
const B_STAFF_EMPLOYEE = randomUUID();
const A_RUN = randomUUID();
const B_RUN = randomUUID();
const A_STAFF_PAYSLIP = randomUUID();
const A_PAYROLL_PAYSLIP = randomUUID();
const B_STAFF_PAYSLIP = randomUUID();

const email = (name: string, tenant: string): string => `${name}-${tenant.slice(0, 8)}@payslip.test`;
const A_STAFF_EMAIL = email('staff-a', TENANT_A);
const A_PAYROLL_EMAIL = email('payroll-a', TENANT_A);
const B_STAFF_EMAIL = email('staff-b', TENANT_B);

async function tokenFor(userId: string, tenantId: string, tenantCode: string, userEmail: string): Promise<string> {
  const row = await owner.accessVersion.findUnique({ where: { userId }, select: { version: true } });
  return issueAccessToken({
    userId,
    tenantId,
    tenantCode,
    email: userEmail,
    accessVersion: row?.version ?? 0,
  });
}

async function call(
  userId: string,
  tenantId: string,
  tenantCode: string,
  userEmail: string,
  query = '',
): Promise<{ status: number; body: { payslips?: Array<{ id: string }>; payslip?: { id: string }; error?: { code: string } } }> {
  const response = await getPayslips(
    new Request(`http://localhost/api/payroll/payslips${query}`, {
      headers: {
        authorization: `Bearer ${await tokenFor(userId, tenantId, tenantCode, userEmail)}`,
      },
    }),
  );
  return { status: response.status, body: await response.json() };
}

const employeeRow = (id: string, tenantId: string, employeeNumber: string, fullName: string, userEmail: string) => ({
  id,
  tenantId,
  employeeNumber,
  fullName,
  email: userEmail,
  joinDate: new Date('2024-01-01'),
});

beforeAll(async () => {
  await owner.plan.create({
    data: {
      code: PLAN,
      name: 'Payslip isolation test',
      modules: { create: [{ moduleCode: 'payroll' }] },
    },
  });

  await owner.tenant.createMany({
    data: [
      { id: TENANT_A, code: TENANT_A_CODE, name: 'Payslip Tenant A', status: 'ACTIVE', planCode: PLAN },
      { id: TENANT_B, code: TENANT_B_CODE, name: 'Payslip Tenant B', status: 'ACTIVE', planCode: PLAN },
    ],
  });
  await owner.tenantModule.createMany({
    data: [
      { tenantId: TENANT_A, moduleCode: 'payroll', status: 'ENABLED' },
      { tenantId: TENANT_B, moduleCode: 'payroll', status: 'ENABLED' },
    ],
  });

  const ownRoleA = await owner.role.create({
    data: {
      tenantId: TENANT_A,
      code: `payslip-own-a-${TENANT_A.slice(0, 8)}`,
      name: 'Payslip employee',
      permissions: { create: [{ tenantId: TENANT_A, permissionCode: 'payroll.payslip.read.own' }] },
    },
  });
  const allRoleA = await owner.role.create({
    data: {
      tenantId: TENANT_A,
      code: `payslip-all-a-${TENANT_A.slice(0, 8)}`,
      name: 'Payslip payroll reader',
      permissions: {
        create: [
          { tenantId: TENANT_A, permissionCode: 'payroll.payslip.read.own' },
          { tenantId: TENANT_A, permissionCode: 'payroll.payslip.read.all' },
        ],
      },
    },
  });
  const ownRoleB = await owner.role.create({
    data: {
      tenantId: TENANT_B,
      code: `payslip-own-b-${TENANT_B.slice(0, 8)}`,
      name: 'Payslip employee',
      permissions: { create: [{ tenantId: TENANT_B, permissionCode: 'payroll.payslip.read.own' }] },
    },
  });

  await owner.user.createMany({
    data: [
      {
        id: A_STAFF_USER,
        tenantId: TENANT_A,
        email: A_STAFF_EMAIL,
        fullName: 'Tenant A staff',
        passwordHash: 'x',
        status: 'ACTIVE',
      },
      {
        id: A_PAYROLL_USER,
        tenantId: TENANT_A,
        email: A_PAYROLL_EMAIL,
        fullName: 'Tenant A payroll reader',
        passwordHash: 'x',
        status: 'ACTIVE',
      },
      {
        id: B_STAFF_USER,
        tenantId: TENANT_B,
        email: B_STAFF_EMAIL,
        fullName: 'Tenant B staff',
        passwordHash: 'x',
        status: 'ACTIVE',
      },
    ],
  });
  await owner.userRole.createMany({
    data: [
      { tenantId: TENANT_A, userId: A_STAFF_USER, roleId: ownRoleA.id },
      { tenantId: TENANT_A, userId: A_PAYROLL_USER, roleId: allRoleA.id },
      { tenantId: TENANT_B, userId: B_STAFF_USER, roleId: ownRoleB.id },
    ],
  });
  await owner.accessVersion.createMany({
    data: [
      { tenantId: TENANT_A, userId: A_STAFF_USER, version: 1 },
      { tenantId: TENANT_A, userId: A_PAYROLL_USER, version: 1 },
      { tenantId: TENANT_B, userId: B_STAFF_USER, version: 1 },
    ],
  });
  await owner.employee.createMany({
    data: [
      employeeRow(A_STAFF_EMPLOYEE, TENANT_A, `A-STAFF-${TENANT_A.slice(0, 8)}`, 'Tenant A staff', A_STAFF_EMAIL),
      employeeRow(A_PAYROLL_EMPLOYEE, TENANT_A, `A-PAY-${TENANT_A.slice(0, 8)}`, 'Tenant A payroll reader', A_PAYROLL_EMAIL),
      employeeRow(B_STAFF_EMPLOYEE, TENANT_B, `B-STAFF-${TENANT_B.slice(0, 8)}`, 'Tenant B staff', B_STAFF_EMAIL),
    ],
  });

  await owner.payrollRun.createMany({
    data: [
      {
        id: A_RUN,
        tenantId: TENANT_A,
        runNumber: `A-${TENANT_A.slice(0, 8)}`,
        periodYear: 2026,
        periodMonth: 11,
        status: 'APPROVED',
        employeeCount: 2,
        totalGross: 17000000,
        totalNet: 17000000,
      },
      {
        id: B_RUN,
        tenantId: TENANT_B,
        runNumber: `B-${TENANT_B.slice(0, 8)}`,
        periodYear: 2026,
        periodMonth: 11,
        status: 'APPROVED',
        employeeCount: 1,
        totalGross: 7000000,
        totalNet: 7000000,
      },
    ],
  });
  await owner.payslip.createMany({
    data: [
      {
        id: A_STAFF_PAYSLIP,
        tenantId: TENANT_A,
        runId: A_RUN,
        employeeId: A_STAFF_EMPLOYEE,
        gross: 10000000,
        deduction: 0,
        net: 10000000,
        snapshot: { employee: A_STAFF_EMPLOYEE },
      },
      {
        id: A_PAYROLL_PAYSLIP,
        tenantId: TENANT_A,
        runId: A_RUN,
        employeeId: A_PAYROLL_EMPLOYEE,
        gross: 7000000,
        deduction: 0,
        net: 7000000,
        snapshot: { employee: A_PAYROLL_EMPLOYEE },
      },
      {
        id: B_STAFF_PAYSLIP,
        tenantId: TENANT_B,
        runId: B_RUN,
        employeeId: B_STAFF_EMPLOYEE,
        gross: 7000000,
        deduction: 0,
        net: 7000000,
        snapshot: { employee: B_STAFF_EMPLOYEE },
      },
    ],
  });

  await resetAccessCache(TENANT_A, A_STAFF_USER);
  await resetAccessCache(TENANT_A, A_PAYROLL_USER);
  await resetAccessCache(TENANT_B, B_STAFF_USER);
});

afterAll(async () => {
  await owner.tenant.deleteMany({ where: { id: { in: [TENANT_A, TENANT_B] } } });
  await owner.plan.delete({ where: { code: PLAN } });
  await owner.$disconnect();
  await disconnectAll();
  await disconnectRedis();
});

describe('payslip isolation through the real handler', () => {
  it('lets an employee list and open only their own payslip', async () => {
    const list = await call(A_STAFF_USER, TENANT_A, TENANT_A_CODE, A_STAFF_EMAIL);
    expect(list.status).toBe(200);
    expect(list.body.payslips?.map((slip) => slip.id)).toEqual([A_STAFF_PAYSLIP]);

    const own = await call(A_STAFF_USER, TENANT_A, TENANT_A_CODE, A_STAFF_EMAIL, `?id=${A_STAFF_PAYSLIP}`);
    expect(own.status).toBe(200);
    expect(own.body.payslip?.id).toBe(A_STAFF_PAYSLIP);

    const colleague = await call(
      A_STAFF_USER,
      TENANT_A,
      TENANT_A_CODE,
      A_STAFF_EMAIL,
      `?id=${A_PAYROLL_PAYSLIP}`,
    );
    expect(colleague.status).toBe(403);
    expect(colleague.body.error?.code).toBe('PERMISSION_DENIED');
  });

  it('does not let a tenant B token read tenant A payslips', async () => {
    const list = await call(B_STAFF_USER, TENANT_B, TENANT_B_CODE, B_STAFF_EMAIL, `?employeeId=${A_STAFF_EMPLOYEE}`);
    expect(list.status).toBe(200);
    expect(list.body.payslips?.map((slip) => slip.id)).toEqual([B_STAFF_PAYSLIP]);
    expect(list.body.payslips?.map((slip) => slip.id)).not.toContain(A_STAFF_PAYSLIP);
    expect(list.body.payslips?.map((slip) => slip.id)).not.toContain(A_PAYROLL_PAYSLIP);

    const detail = await call(B_STAFF_USER, TENANT_B, TENANT_B_CODE, B_STAFF_EMAIL, `?id=${A_STAFF_PAYSLIP}`);
    expect(detail.status).toBe(404);
    expect(detail.body.error?.code).toBe('NOT_FOUND');
  });

  it('lets payroll.payslip.read.all read tenant A but not tenant B', async () => {
    const staff = await call(
      A_PAYROLL_USER,
      TENANT_A,
      TENANT_A_CODE,
      A_PAYROLL_EMAIL,
      `?employeeId=${A_STAFF_EMPLOYEE}`,
    );
    const payroll = await call(
      A_PAYROLL_USER,
      TENANT_A,
      TENANT_A_CODE,
      A_PAYROLL_EMAIL,
      `?employeeId=${A_PAYROLL_EMPLOYEE}`,
    );
    expect(staff.status).toBe(200);
    expect(payroll.status).toBe(200);
    expect(staff.body.payslips?.map((slip) => slip.id)).toEqual([A_STAFF_PAYSLIP]);
    expect(payroll.body.payslips?.map((slip) => slip.id)).toEqual([A_PAYROLL_PAYSLIP]);

    const otherTenant = await call(
      A_PAYROLL_USER,
      TENANT_A,
      TENANT_A_CODE,
      A_PAYROLL_EMAIL,
      `?employeeId=${B_STAFF_EMPLOYEE}`,
    );
    expect(otherTenant.status).toBe(200);
    expect(otherTenant.body.payslips).toEqual([]);

    const otherTenantDetail = await call(
      A_PAYROLL_USER,
      TENANT_A,
      TENANT_A_CODE,
      A_PAYROLL_EMAIL,
      `?id=${B_STAFF_PAYSLIP}`,
    );
    expect(otherTenantDetail.status).toBe(404);
    expect(otherTenantDetail.body.error?.code).toBe('NOT_FOUND');
  });
});
