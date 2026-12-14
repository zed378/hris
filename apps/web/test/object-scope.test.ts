import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type RunStatus } from '@prisma/client';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { disconnectAll, withTenant } from '@hrms/db';
import { finishRun } from '@hrms/core/payroll';
import { sendPush } from '@hrms/core/notification';
import { disconnectRedis, resetAccessCache } from '@hrms/cache';
import { issueAccessToken } from '@hrms/core/auth';
import { CONSENT_VERSION, reviewPunch } from '@hrms/core/attendance';
import { GET as balances } from '../src/app/api/leave/balances/route.ts';
import { GET as requests } from '../src/app/api/leave/requests/route.ts';
import { GET as schedules } from '../src/app/api/attendance/schedules/route.ts';
import { GET as sites } from '../src/app/api/attendance/work-sites/route.ts';
import { POST as punch } from '../src/app/api/attendance/punch/route.ts';
import { POST as review } from '../src/app/api/attendance/review/route.ts';
import { POST as manual } from '../src/app/api/attendance/manual-punch/route.ts';
import { POST as changeRun } from '../src/app/api/payroll/runs/[id]/route.ts';
import { POST as subscribe, DELETE as unsubscribe } from '../src/app/api/notifications/subscriptions/route.ts';

config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL']! }) });
const tenantId = randomUUID();
const tenantCode = `scope-${tenantId.slice(0, 8)}`;
const leaveTypeId = randomUUID();
const day = new Date('2027-03-01');
const basic = ['core.profile.read.own', 'leave.balance.read.own', 'leave.request.read.own',
  'attendance.record.read.own', 'attendance.punch.create.own'];
const team = ['leave.request.read.team', 'attendance.record.read.team'];
function person(code: string, extra: string[] = []) {
  return { code, userId: randomUUID(), employeeId: randomUUID(), email: `${code}@${tenantCode}.test`,
    permissions: [...basic, ...extra] };
}
const staff = person('staff');
const lead = person('lead', team);
const former = person('former');
const unlinked = person('unlinked', team);
const hr = person('hr', ['leave.request.read.all', 'leave.balance.manage', 'attendance.shift.manage',
  'attendance.review.handle', 'attendance.record.correct', 'payroll.run.execute', 'payroll.run.approve']);
const executor = person('executor', ['payroll.run.execute']);
const people = [staff, lead, former, unlinked, hr, executor];

beforeAll(async () => {
  await db.tenant.create({ data: { id: tenantId, code: tenantCode, name: tenantCode, status: 'ACTIVE', planCode: 'basic' } });
  for (const moduleCode of ['core', 'leave', 'attendance', 'payroll']) {
    await db.tenantModule.create({ data: { tenantId, moduleCode, status: 'ENABLED' } });
  }
  for (const { code, userId, employeeId, email, permissions } of people) {
    const role = await db.role.create({ data: { tenantId, code, name: code,
      permissions: { create: permissions.map((permissionCode) => ({ tenantId, permissionCode })) } } });
    await db.user.create({ data: { id: userId, tenantId, email, fullName: code, passwordHash: 'x', status: 'ACTIVE' } });
    await db.userRole.create({ data: { tenantId, userId, roleId: role.id } });
    await db.accessVersion.create({ data: { tenantId, userId, version: 1 } });
    if (userId !== unlinked.userId) await db.employee.create({ data: {
      id: employeeId, tenantId, employeeNumber: code, fullName: code, email, joinDate: new Date('2020-01-01'),
    } });
  }
  await db.leaveType.create({ data: { tenantId, id: leaveTypeId, code: 'AL', name: 'Cuti Tahunan' } });
  const unit = { tenantId, code: 'ops', name: 'Ops' };
  const department = await db.department.create({ data: { ...unit, path: '/ops' } });
  const position = await db.position.create({ data: unit });
  for (const p of [staff, former]) await db.employment.create({ data: {
    tenantId, employeeId: p.employeeId, managerId: lead.employeeId, type: 'PKWTT',
    departmentId: department.id, positionId: position.id, effectiveFrom: new Date('2021-01-01'),
    effectiveTo: p === former ? new Date('2022-01-01') : null,
  } });
});

afterAll(async () => {
  const where = { tenantId };
  await db.$transaction([
    db.pushSubscription.deleteMany({ where }), db.payrollRun.deleteMany({ where }),
    db.attendanceDay.deleteMany({ where }), db.attendanceConsent.deleteMany({ where }),
    db.punchLog.deleteMany({ where }), db.workSite.deleteMany({ where }), db.schedule.deleteMany({ where }),
    db.leaveRequest.deleteMany({ where }), db.leaveBalance.deleteMany({ where }), db.leaveType.deleteMany({ where }),
    db.employment.deleteMany({ where }), db.employee.deleteMany({ where }),
    db.department.deleteMany({ where }), db.position.deleteMany({ where }),
    db.outboxMessage.deleteMany({ where }),
    db.tenant.deleteMany({ where: { id: tenantId } }),
  ]);
  for (const p of people) await resetAccessCache(tenantId, p.userId);
  await db.$disconnect();
  await disconnectAll();
  await disconnectRedis();
});

async function call(handler: typeof balances, actor: typeof staff, path: string, body?: unknown,
  method = body ? 'POST' : 'GET', params: Record<string, string> = {}) {
  const token = await issueAccessToken({ tenantId, tenantCode, userId: actor.userId, email: actor.email, accessVersion: 1 });
  const response = await handler(new Request(`http://localhost/api/${path}`, {
    method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }), { params: Promise.resolve(params) });
  return { status: response.status, body: response.status === 204 ? null : await response.json() };
}

function refusal(status: number, code: string) {
  return { status, body: { error: { code } } };
}

it('FR1 binds ledgerFor to the employee selected for balances', async () => {
  const { id } = await db.leaveBalance.create({ data: { tenantId, employeeId: staff.employeeId, leaveTypeId, periodYear: 2027 } });
  const path = 'leave/balances?year=2027&ledgerFor=';
  expect(await call(balances, staff, path + id)).toMatchObject({ status: 200, body: { ledger: [] } });
  expect(await call(balances, hr, path + id + `&employeeId=${staff.employeeId}`)).toMatchObject({ status: 200 });
  for (const key of [id, randomUUID()]) {
    expect.soft(await call(balances, lead, path + key)).toMatchObject(refusal(404, 'NOT_FOUND'));
  }
  expect(await call(balances, lead, path)).toMatchObject(refusal(400, 'VALIDATION_FAILED'));
});

it('FR2 restricts all to self, current reports and assigned approvals for team readers', async () => {
  for (const p of [staff, lead, former, hr, executor]) await db.leaveRequest.create({ data: {
    tenantId, leaveTypeId, employeeId: p.employeeId, requestNumber: p.code, reason: 'Test',
    startDate: day, endDate: day, totalDays: 1, status: 'PENDING',
    currentApproverId: p === hr ? lead.userId : unlinked.userId,
  } });
  async function check(actor: typeof staff, expected: typeof people) {
    const result = await call(requests, actor, 'leave/requests?scope=all');
    expect(result.status).toBe(200);
    expect.soft(result.body.requests.map((row: { employeeId: string }) => row.employeeId).sort())
      .toEqual(expected.map((p) => p.employeeId).sort());
  }
  await check(lead, [staff, lead, hr]);
  await check(unlinked, [staff, lead, former, executor]);
  await check(hr, [staff, lead, former, hr, executor]);
  await check(staff, [staff]);
});

it('FR3 limits schedules to own and current team, including explicit filters', async () => {
  const scheduled = [lead, staff, former];
  await db.schedule.createMany({ data: scheduled.map(({ employeeId }) => ({ tenantId, employeeId, workDate: day })) });
  const path = 'attendance/schedules?from=2027-03-01&to=2027-03-01';
  async function check(actor: typeof staff, expected: typeof people) {
    const result = await call(schedules, actor, path);
    expect(result.status).toBe(200);
    expect.soft(result.body.schedules.map((row: { employeeId: string }) => row.employeeId).sort())
      .toEqual(expected.map((p) => p.employeeId).sort());
  }
  await check(staff, [staff]);
  await check(lead, [lead, staff]);
  await check(unlinked, []);
  await check(hr, scheduled);
  for (const actor of [staff, lead, unlinked]) {
    expect.soft(await call(schedules, actor, `${path}&employeeId=${former.employeeId}`))
      .toMatchObject(refusal(403, 'PERMISSION_DENIED'));
  }
  expect(await call(schedules, lead, `${path}&employeeId=${staff.employeeId}`))
    .toMatchObject({ status: 200, body: { schedules: [{ employeeId: staff.employeeId }] } });
});

it('FR4 returns office networks only to shift managers', async () => {
  const ipRanges = ['192.0.2.0/24'];
  await db.workSite.create({ data: { tenantId, code: 'HQ', name: 'HQ', latitude: 0, longitude: 0, ipRanges } });
  const path = 'attendance/work-sites';
  expect((await call(sites, hr, path)).body.sites[0]).toMatchObject({ ipRanges });
  expect((await call(sites, staff, path)).body.sites[0]).not.toHaveProperty('ipRanges');
});

it('FR5 refuses HR reviewing their own punch', async () => {
  const created = await call(punch, hr, 'attendance/punch', { type: 'IN', punchedAt: new Date(), dedupeKey: randomUUID() });
  expect(created.status).toBe(201);
  const punchId = created.body.id;
  expect(await call(review, hr, 'attendance/review', { punchId, approve: true, reason: 'Test' }))
    .toMatchObject(refusal(403, 'PERMISSION_DENIED'));
  expect(await db.punchLog.findUniqueOrThrow({ where: { id: punchId } })).toMatchObject({ reviewedBy: null });
});

it('FR5 refuses a manual entry for HR themselves', async () => {
  const data = { employeeId: hr.employeeId, type: 'OUT', punchedAt: new Date(), reason: 'Test' };
  expect(await call(manual, hr, 'attendance/manual-punch', data)).toMatchObject(refusal(403, 'PERMISSION_DENIED'));
  expect(await db.punchLog.count({ where: { tenantId, source: 'MANUAL' } })).toBe(0);
  expect((await call(manual, hr, 'attendance/manual-punch', { ...data, employeeId: staff.employeeId })).status).toBe(201);
});

it('FR5 compares the addresses without regard to case', async () => {
  const where = { id: lead.employeeId };
  const punchId = randomUUID();
  await db.punchLog.create({ data: { id: punchId, tenantId, employeeId: lead.employeeId, type: 'IN',
    punchedAt: new Date(), workDate: day, source: 'WEB', dedupeKey: randomUUID() } as never });
  await db.employee.update({ where, data: { email: lead.email.toUpperCase() } });
  try {
    await expect(withTenant(tenantId, (tx) => reviewPunch(tx, tenantId, { punchId, approve: true, note: 'Test' } as never, lead.userId)))
      .rejects.toMatchObject({ kind: 'forbidden' });
  } finally {
    await db.employee.update({ where, data: { email: lead.email } });
  }
});

it('FR2 refuses a malformed date range', async () => {
  expect(await call(requests, hr, 'leave/requests?scope=all&from=abc&to=2027-01-01')).toMatchObject(refusal(400, 'VALIDATION_FAILED'));
});

it('FR6 scores reused photos but keeps the original on a retry', async () => {
  for (const { employeeId } of [staff, lead]) await db.attendanceConsent.create({ data: {
    tenantId, employeeId, consentType: 'PHOTO', version: CONSENT_VERSION.PHOTO, grantedAt: new Date(),
  } });
  const data = { type: 'IN', punchedAt: new Date(), photoKey: randomUUID(), dedupeKey: randomUUID() };
  const path = 'attendance/punch';
  const first = await call(punch, staff, path, data);
  expect(first.status).toBe(201);
  const retry = await call(punch, staff, path, data);
  expect(retry).toMatchObject({ status: 200, body: { duplicate: true, id: first.body.id } });
  expect(retry.body.flags).not.toContainEqual(expect.objectContaining({ code: 'PHOTO_REUSED' }));
  const second = await call(punch, lead, path, { ...data, dedupeKey: randomUUID() });
  expect(second.status).toBe(201);
  expect.soft(second.body.flags).toContainEqual(expect.objectContaining({ code: 'PHOTO_REUSED', penalty: 50 }));
  expect(second.body.flags).not.toContainEqual(expect.objectContaining({ code: 'NO_PHOTO' }));
  expect(await db.punchLog.findMany({ where: { tenantId, photoKey: data.photoKey }, select: { id: true } }))
    .toEqual([{ id: first.body.id }]);
  expect(await db.punchLog.findUniqueOrThrow({ where: { id: second.body.id } }))
    .toMatchObject({ photoKey: null, photoExpiresAt: null, trustFlags: second.body.flags });
});

let month = 0;
async function createRun(status: RunStatus) {
  const period = month++;
  return db.payrollRun.create({ data: { tenantId, status, runNumber: randomUUID(),
    periodYear: 2027 + Math.floor(period / 12), periodMonth: period % 12 + 1 } });
}
function action(actor: typeof staff, id: string, body: unknown) {
  return call(changeRun, actor, `payroll/runs/${id}`, body, 'POST', { id });
}
const cancel = { action: 'cancel', reason: 'Incorrect period' };

it.each(['APPROVED', 'PAID', 'CANCELLED'] as const)('FR7 stops execute-only cancellation of %s', async (status) => {
  const { id } = await createRun(status);
  expect(await action(executor, id, cancel)).toMatchObject(status === 'APPROVED'
    ? refusal(403, 'PERMISSION_DENIED') : refusal(409, 'CONFLICT'));
  expect(await db.payrollRun.findUniqueOrThrow({ where: { id } })).toMatchObject({ status });
  if (status === 'APPROVED') expect((await action(hr, id, cancel)).status).toBe(200);
});

it('FR7 reports a missing run', async () => {
  expect(await action(executor, randomUUID(), cancel)).toMatchObject(refusal(404, 'NOT_FOUND'));
});

it.each(['DRAFT', 'CALCULATING', 'CALCULATED', 'FAILED'] as const)('FR7 allows cancellation of %s', async (status) => {
  const { id } = await createRun(status);
  expect(await action(executor, id, cancel)).toMatchObject({ status: 200, body: { id, status: 'CANCELLED' } });
});

it('FR8 audits approval and cancellation with actor, prior state and reason', async () => {
  const { id } = await createRun('CALCULATED');
  expect((await action(hr, id, { action: 'approve' })).status).toBe(200);
  expect((await action(hr, id, cancel)).status).toBe(200);
  const rows = await db.auditLog.findMany({ where: { tenantId, entityId: id, actorUserId: hr.userId },
    orderBy: { id: 'asc' }, select: { action: true, before: true, after: true } });
  expect(rows).toMatchObject([
    { action: 'payroll.run.approved', before: { status: 'CALCULATED' }, after: { status: 'APPROVED' } },
    { action: 'payroll.run.cancelled', before: { status: 'APPROVED' }, after: { status: 'CANCELLED', reason: cancel.reason } },
  ]);
});

it('FR9 keeps a cancellation when the worker finishes late', async () => {
  const { id } = await createRun('DRAFT');
  expect((await action(executor, id, { action: 'calculate' })).status).toBe(202);
  expect((await action(executor, id, cancel)).status).toBe(200);
  await withTenant(tenantId, (tx) => finishRun(tx, tenantId, id, [], executor.userId));
  expect.soft(await db.payrollRun.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'CANCELLED', calculatedAt: null });
  expect(await db.auditLog.count({ where: { tenantId, entityId: id, action: 'payroll.run.calculated' } })).toBe(0);
});

it('FR9 still finishes a calculating run and allows payment after approval', async () => {
  const { id } = await createRun('CALCULATING');
  await withTenant(tenantId, (tx) => finishRun(tx, tenantId, id, [], executor.userId));
  expect((await action(hr, id, { action: 'approve' })).status).toBe(200);
  expect(await action(hr, id, { action: 'markPaid' })).toMatchObject({ status: 200, body: { id, status: 'PAID' } });
});

it.each([
  ['DRAFT', 'calculate', 'CANCELLED'],
  ['CALCULATED', 'approve', 'CANCELLED'],
  ['APPROVED', 'markPaid', 'CANCELLED'],
  ['CALCULATED', 'cancel', 'APPROVED'],
] as const)('FR9 rejects a stale %s → %s decision', async (status, operation, winner) => {
  const { id } = await createRun(status);
  let response: ReturnType<typeof action> | undefined;
  await db.$transaction(async (tx) => {
    await tx.payrollRun.update({ where: { tenantId, id }, data: { status: winner } });
    response = action(operation === 'cancel' ? executor : hr, id, operation === 'cancel' ? cancel : { action: operation });
    // Commit only once the handler has read the previous state and is waiting on this transaction.
    await expect.poll(async () => {
      const waiting = await tx.$queryRaw<{ blocked: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM pg_locks
          WHERE locktype = 'transactionid' AND NOT granted AND transactionid = pg_current_xact_id()::xid
        ) AS blocked`;
      return waiting[0]?.blocked;
    }, { timeout: 3000 }).toBe(true);
  });
  expect(await response).toMatchObject(refusal(409, 'CONFLICT'));
  expect(await db.payrollRun.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: winner });
  expect(await db.auditLog.count({ where: { tenantId, entityId: id } })).toBe(0);
});

const subscriptions = 'notifications/subscriptions';
const keys = { p256dh: randomUUID(), auth: randomUUID() };

it('FR10 only removes subscriptions owned by the caller', async () => {
  const endpoint = `https://fcm.googleapis.com/${randomUUID()}`;
  expect((await call(subscribe, staff, subscriptions, { endpoint, keys })).status).toBe(201);
  expect(await call(unsubscribe, lead, subscriptions, { endpoint }, 'DELETE'))
    .toMatchObject({ status: 200, body: { removed: false } });
  expect(await call(unsubscribe, staff, subscriptions, { endpoint }, 'DELETE'))
    .toMatchObject({ status: 200, body: { removed: true } });
});

it('FR11 rejects non-service endpoints and accepts HTTPS push providers', async () => {
  for (const origin of ['http://127.0.0.1', 'https://169.254.169.254', 'https://localhost',
    'https://push.apple.com.example.org', 'https://user@fcm.googleapis.com', 'https://fcm.googleapis.com:444',
    'http://fcm.googleapis.com', 'https://evil-push.apple.com', 'https://sub.fcm.googleapis.com']) {
    const endpoint = `${origin}/${randomUUID()}`;
    expect.soft(await call(subscribe, staff, subscriptions, { endpoint, keys })).toMatchObject(refusal(400, 'VALIDATION_FAILED'));
  }
  expect.soft(await db.pushSubscription.count({ where: { tenantId, userId: staff.userId } })).toBe(0);
  for (const host of ['fcm.googleapis.com:443', 'updates.push.services.mozilla.com', 'wns2-db5p.notify.windows.com',
    'web.push.apple.com', 'a.push.apple.com']) {
    const endpoint = `https://${host}/${randomUUID()}`;
    expect((await call(subscribe, staff, subscriptions, { endpoint, keys })).status).toBe(201);
  }
});

it('FR11 prunes legacy endpoints before delivery even when push is disabled', async () => {
  const endpoint = `https://legacy.invalid/${randomUUID()}`;
  const userId = lead.userId;
  await db.pushSubscription.create({ data: { tenantId, userId, endpoint, ...keys } });
  const original = process.env['VAPID_PUBLIC_KEY'];
  try {
    delete process.env['VAPID_PUBLIC_KEY'];
    const result = await withTenant(tenantId, (tx) => sendPush(tx, tenantId, userId,
      { title: 'Test', body: 'Test', tag: 'test', url: '/' }));
    expect(result).toEqual({ sent: 0, failed: 0, pruned: 1 });
    expect(await db.pushSubscription.count({ where: { tenantId, userId } })).toBe(0);
  } finally {
    if (original !== undefined) process.env['VAPID_PUBLIC_KEY'] = original;
  }
});
