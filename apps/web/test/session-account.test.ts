import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { deliverNotification, setEmailTransport } from '@hrms/core/notification';
import { POST as invite } from '../src/app/api/users/from-employees/route.ts';
import { POST as forgot } from '../src/app/api/auth/password/forgot/route.ts';
import { GET as audit } from '../src/app/api/audit/route.ts';
import { GET as attendance } from '../src/app/api/attendance/me/route.ts';
import { disconnectRedis, resetAccessCache } from '@hrms/cache';
import { disconnectAll } from '@hrms/db';
import { POST as logout } from '../src/app/api/auth/logout/route.ts';
import { POST as refresh } from '../src/app/api/auth/refresh/route.ts';
import { issueAccessToken, signJwt } from '@hrms/core/auth';
import { POST as create } from '../src/app/api/employees/route.ts';
import { PATCH as update } from '../src/app/api/employees/[id]/route.ts';
import { PATCH as bulk } from '../src/app/api/employees/bulk/route.ts';
import { POST as preview } from '../src/app/api/employees/import/route.ts';
import { POST as commit } from '../src/app/api/employees/import/[id]/commit/route.ts';
import { xlsxResponse } from '../src/lib/xlsx.ts';
import { GET as detail } from '../src/app/admin/api/tenants/detail/route.ts';

config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL']! }) });
const tenantId = randomUUID();
const tenantCode = `session-${tenantId.slice(0, 8)}`;
const userId = randomUUID();
const email = `${tenantCode}@example.test`;

beforeAll(async () => {
  await db.tenant.create({ data: { id: tenantId, code: tenantCode, name: tenantCode, status: 'ACTIVE', planCode: 'basic' } });
  await db.user.create({ data: { id: userId, tenantId, email, fullName: 'HR', passwordHash: 'x', status: 'ACTIVE' } });
  await db.tenantModule.createMany({ data: ['employee', 'iam', 'attendance'].map(moduleCode => ({ tenantId, moduleCode, status: 'ENABLED' as const })) });
  const permissions = ['employee.employee.create', 'employee.employee.update', 'employee.import.execute', 'iam.user.create', 'iam.audit.read', 'attendance.record.read.own'];
  const role = await db.role.create({ data: {
    tenantId, code: 'HR', name: 'HR', permissions: { create: permissions.map(permissionCode => ({ tenantId, permissionCode })) },
  } });
  await db.userRole.create({ data: { tenantId, userId, roleId: role.id } });
  await db.role.create({ data: { tenantId, code: 'EMPLOYEE', name: 'Employee' } });
  await db.accessVersion.create({ data: { tenantId, userId, version: 1 } });
});

async function call(handler: typeof create, body: unknown, id?: string, url = 'http://localhost/api/employees') {
  const token = await issueAccessToken({ tenantId, tenantCode, userId, email, accessVersion: 1 });
  const headers = new Headers({ authorization: `Bearer ${token}` });
  if (!(body instanceof FormData)) headers.set('content-type', 'application/json');
  const request = new Request(url, {
    method: body === undefined ? 'GET' : handler === update || handler === bulk ? 'PATCH' : 'POST',
    headers, body: body instanceof FormData || typeof body === 'string' ? body : JSON.stringify(body),
  });
  return handler(request, { params: Promise.resolve(id ? { id } : {}) });
}

const employee = () => ({ employeeNumber: randomUUID().slice(0, 12), fullName: 'Test Employee', joinDate: new Date() });
const seed = (address: string | null = null) => db.employee.create({ data: { ...employee(), tenantId, email: address } });

async function upload(addresses: string[]) {
  const rows = [['Employee number', 'Name', 'Join date', 'Email'], ...addresses.map(address => [employee().employeeNumber, 'Test Employee', '2025-04-01', address])];
  const sheet = await xlsxResponse({ rows, rowCount: addresses.length, truncated: false }, { sheet: 'Employees', fileName: 'employees.xlsx' });
  const form = new FormData();
  form.set('file', await sheet.blob(), 'employees.xlsx');
  const response = await call(preview, form);
  expect(response.status).toBe(201);
  return response.json();
}

for (const [fr, address, status] of [['FR4', 'used@example.test', 409], ['FR5', email, 403]] as const) {
  it(`${fr} checks create, update, bulk and import`, async () => {
    if (fr === 'FR4') await seed(` ${address.toUpperCase()} `);
    const fields = { email: ` ${address.toUpperCase()} ` };
    const target = await seed();
    const change = { id: target.id, version: target.version, fields };
    const created = await call(create, { ...employee(), ...fields });
    expect.soft(created.status).toBe(status);
    const modified = await call(update, { version: target.version, ...fields }, target.id);
    expect.soft(modified.status).toBe(status);
    if (status === 403) expect.soft(await modified.json()).toMatchObject({ error: { code: 'PERMISSION_DENIED' } });
    const other = await seed();
    const result = await call(bulk, { changes: [{ ...change, id: other.id }] });
    expect.soft(await result.json()).toMatchObject({ failed: 1, saved: 0 });
    expect(await upload([address])).toMatchObject({ errorRows: 1, sampleErrors: [{ errors: [{ field: 'email' }] }] });
  });
}

it('FR4 checks duplicates within a sheet and rechecks before commit', async () => {
  const job = await upload(['New@example.test', 'NEW@example.test', 'Next@example.test']);
  expect.soft(job.validRows).toBe(2);
  await seed('new@example.test');
  const response = await call(commit, {}, job.jobId);
  expect(await response.json()).toMatchObject({ committed: 1, skipped: 2 });
  expect(await db.employee.count({ where: { tenantId, email: 'next@example.test' } })).toBe(1);
});

it('FR6 audits changed email without either address', async () => {
  const { id, version } = await seed('old@example.test');
  expect((await call(update, { version, email: 'Changed@example.test' }, id)).status).toBe(200);
  const audit = await db.auditLog.findFirstOrThrow({ where: { tenantId, entityId: id, action: 'employee.updated' } });
  expect(audit.after).toMatchObject({ emailChanged: true });
  expect(JSON.stringify([audit.before, audit.after])).not.toContain('@');
  expect((await db.employee.findUniqueOrThrow({ where: { id } })).email).toBe('changed@example.test');
});

it('FR7 keeps omitted PII and clears only explicit null', async () => {
  const result = await call(create, { ...employee(), taxId: '123456789012345', bankAccount: '1234567890' });
  expect(result.status).toBe(201);
  const { id } = await result.json();
  const read = () => db.employee.findUniqueOrThrow({ where: { id } });
  const before = await read();
  expect((await call(update, { version: before.version, nationalId: '1234567890123456' }, id)).status).toBe(200);
  const after = await read();
  expect(after.nationalIdEncrypted).toBeTruthy();
  expect(after.taxIdEncrypted === before.taxIdEncrypted && !!before.taxIdEncrypted).toBe(true);
  expect(after.bankAccountEncrypted === before.bankAccountEncrypted && !!before.bankAccountEncrypted).toBe(true);
  expect((await call(update, { version: after.version, taxId: null }, id)).status).toBe(200);
  expect(await read()).toMatchObject({ taxIdMasked: null, taxIdEncrypted: null, taxIdIndex: null, bankAccountEncrypted: before.bankAccountEncrypted });
});

it('FR5 allows resaving an existing link even with legacy duplicates', async () => {
  const target = await seed(email);
  await seed(email.toUpperCase());
  expect((await call(update, { version: target.version, email }, target.id)).status).toBe(200);
});

it('FR8 reserves invite-all for a valid object without employeeIds', async () => {
  await seed(`invite-${tenantCode}@example.test`);
  const before = await db.user.count({ where: { tenantId } });
  for (const body of ['{', { employeeIds: [] }]) {
    expect.soft((await call(invite, body)).status).toBe(400);
  }
  expect.soft(await db.user.count({ where: { tenantId } })).toBe(before);
  expect((await call(invite, { roleCode: 'EMPLOYEE' })).status).toBe(201);
});

for (const [topic, prefix] of [['iam.user.invited', 'invitation'], ['auth.password.reset_requested', 'password_reset']] as const) {
  it(`FR9 FR10 fails privately and stores a digest for ${topic}`, async () => {
    if (prefix === 'invitation') {
      const target = await seed(`target-${tenantCode}@example.test`);
      const response = await call(invite, { employeeIds: [target.id] });
      expect(await response.json()).toMatchObject({ invited: 1 });
    } else {
      expect((await call(forgot, { tenantCode, email })).status).toBe(204);
    }
    const event = await db.outboxMessage.findFirstOrThrow({ where: { tenantId, topic }, orderBy: { createdAt: 'desc' } });
    const payload = event.payload as Record<string, string>;
    const digest = createHash('sha256').update(payload['token']!).digest('hex');
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('RESEND_API_KEY', '');
    vi.stubEnv('EMAIL_FROM', '');
    setEmailTransport(null);
    const output = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const printed = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const result = await deliverNotification(tenantId, topic, payload);
      expect.soft(printed.mock.calls.length + output.mock.calls.length).toBe(0);
      expect.soft(result.status).toBe('failed');
      const row = await db.notificationLog.findFirstOrThrow({ where: { tenantId, topic } });
      expect.soft(row.status).toBe('FAILED');
      expect(row.dedupeKey === `${prefix}:${digest}`).toBe(true);
    } finally {
      output.mockRestore();
      printed.mockRestore();
      vi.unstubAllEnvs();
      setEmailTransport(null);
    }
  });
}

it('FR11 replaces oversized correlation IDs in both web gateways', async () => {
  for (const route of [refresh, detail]) {
    for (const id of ['x'.repeat(10240), 'good.ID-123_']) {
      const response = await route(new Request('http://localhost/', { headers: { 'x-correlation-id': id } }));
      const { error } = await response.json();
      expect.soft(/^[A-Za-z0-9._-]{8,64}$/.test(error.correlationId)).toBe(true);
      if (id.length < 64) expect(error.correlationId).toBe(id);
    }
  }
});

it('FR13 rejects malformed cursors and days', async () => {
  await seed(email);
  for (const cursor of ['bad', '9223372036854775808', '-1', '']) {
    expect.soft((await call(audit, undefined, undefined, `http://localhost/api/audit?cursor=${cursor}`)).status).toBe(400);
  }
  for (const days of ['bad', '-1', '0.5', 'Infinity', '']) {
    expect.soft((await call(attendance, undefined, undefined, `http://localhost/api/attendance/me?days=${days}`)).status).toBe(400);
  }
});

afterAll(async () => {
  await db.importJob.deleteMany({ where: { tenantId } });
  await db.employee.deleteMany({ where: { tenantId } });
  await db.outboxMessage.deleteMany({ where: { tenantId } });
  await db.notificationLog.deleteMany({ where: { tenantId } });
  await db.tenant.deleteMany({ where: { id: tenantId } });
  await resetAccessCache(tenantId, userId);
  await db.$disconnect();
  await disconnectAll();
  await disconnectRedis();
});

it('FR3 refuses a session whose superuser no longer exists', async () => {
  const token = await signJwt({ email }, { subject: randomUUID(), audience: 'hrms-admin', realm: 'admin', ttlSeconds: 60 });
  const response = await detail(new Request(`http://localhost/admin/api/tenants/detail?tenantId=${tenantId}`, {
    headers: { authorization: `Bearer ${token}` },
  }));
  expect(response.status).toBe(401);
});

it('FR3 refuses a live token once the superuser is deactivated', async () => {
  const superuserId = randomUUID();
  await db.superuser.create({ data: { id: superuserId, email: `${superuserId}@platform.test`, fullName: 'Test', passwordHash: 'x', totpSecret: 'x', isActive: true } });
  try {
    const token = await signJwt({ email }, { subject: superuserId, audience: 'hrms-admin', realm: 'admin', ttlSeconds: 60 });
    const call = async () => (await detail(new Request(`http://localhost/admin/api/tenants/detail?tenantId=${tenantId}`, {
      headers: { authorization: `Bearer ${token}` },
    }))).status;
    expect(await call()).toBe(200);
    await db.superuser.update({ where: { id: superuserId }, data: { isActive: false } });
    expect(await call()).toBe(401);
  } finally {
    await db.superuser.delete({ where: { id: superuserId } });
  }
});

it('FR1 commits one successor and keeps the winning session active', async () => {
  const familyId = randomUUID();
  const raw = randomUUID();
  const tokenHash = createHash('sha256').update(raw).digest('hex');
  await db.refreshToken.create({ data: { tenantId, userId, tokenHash, familyId, expiresAt: new Date(Date.now() + 60000) } });
  const rotate = () => refresh(new Request('http://localhost/api/auth/refresh', {
    method: 'POST', headers: { cookie: `hrms_rt=${raw}` },
  }));
  const responses = await Promise.all([rotate(), rotate()]);
  expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
  const conflict = responses.find(r => r.status === 409)!;
  expect(conflict.headers.has('set-cookie')).toBe(false);
  expect(await conflict.json()).toMatchObject({ error: { code: 'CONFLICT' } });
  const where = { tenantId, familyId };
  expect(await db.refreshToken.count({ where })).toBe(2);
  expect(await db.refreshToken.count({ where: { ...where, revokedAt: null } })).toBe(2);
  await db.refreshToken.updateMany({ where, data: { createdAt: new Date(Date.now() - 11_000) } });
  expect((await rotate()).status).toBe(401);
  expect(await db.refreshToken.count({ where: { ...where, revokedAt: null } })).toBe(0);
});

describe('P1-21 a replay after rotation', () => {
  const callWith = (handler: typeof refresh, cookie: string) =>
    handler(new Request('http://localhost/api/auth/refresh', { method: 'POST', headers: { cookie } }));

  async function rotated() {
    const familyId = randomUUID();
    const raw = `hrms_rt=${randomUUID()}`;
    const tokenHash = createHash('sha256').update(raw.slice(8)).digest('hex');
    await db.refreshToken.create({ data: { tenantId, userId, tokenHash, familyId, expiresAt: new Date(Date.now() + 60000) } });
    const won = await callWith(refresh, raw);
    expect(won.status).toBe(200);
    return { familyId, raw, winner: won.headers.get('set-cookie')!.split(';')[0]! };
  }
  const audits = (familyId: string, action: string) =>
    db.auditLog.count({ where: { tenantId, entityId: familyId, action } });
  const live = (familyId: string) => db.refreshToken.count({ where: { tenantId, familyId, revokedAt: null } });
  const age = (familyId: string, ms: number) =>
    db.refreshToken.updateMany({ where: { tenantId, familyId }, data: { createdAt: new Date(Date.now() - ms) } });

  it('is refused within ten seconds without ending the session', async () => {
    const { familyId, raw, winner } = await rotated();
    for (let i = 0; i < 2; i += 1) {
      const replay = await callWith(refresh, raw);
      expect(replay.status).toBe(409);
      expect(replay.headers.has('set-cookie')).toBe(false);
      const body = await replay.json();
      expect(body).toMatchObject({ error: { code: 'CONFLICT' } });
      expect(body).not.toHaveProperty('accessToken');
    }
    expect(await db.refreshToken.count({ where: { tenantId, familyId } })).toBe(2);
    expect(await live(familyId)).toBe(2);
    expect(await audits(familyId, 'auth.token.replay_refused')).toBe(2);
    expect(await audits(familyId, 'auth.token.reuse_detected')).toBe(0);
    expect((await callWith(refresh, winner)).status).toBe(200);
  });

  it('revokes the family after ten seconds, even when it was replayed before', async () => {
    const { familyId, raw, winner } = await rotated();
    expect((await callWith(refresh, raw)).status).toBe(409);
    await age(familyId, 11_000);
    const late = await callWith(refresh, raw);
    expect(late.status).toBe(401);
    expect(await late.json()).toMatchObject({ error: { code: 'TOKEN_REUSE_DETECTED' } });
    expect(await live(familyId)).toBe(0);
    expect(await audits(familyId, 'auth.token.reuse_detected')).toBe(1);
    expect((await callWith(refresh, winner)).status).toBe(401);
  });

  it('is an ended session, not a conflict, after logout', async () => {
    const { familyId, raw, winner } = await rotated();
    expect((await callWith(logout, winner)).status).toBe(204);
    const replay = await callWith(refresh, raw);
    expect(replay.status).toBe(401);
    expect(await replay.json()).toMatchObject({ error: { code: 'TOKEN_EXPIRED' } });
    expect(await live(familyId)).toBe(0);
  });
});
