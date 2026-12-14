import { fileURLToPath } from 'node:url';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { config as loadEnv } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

loadEnv({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../../.env'), quiet: true });

import { disconnectAll } from '@hrms/db';
import { disconnectRedis, resetAccessCache } from '@hrms/cache';
import { issueAccessToken } from '@hrms/core/auth';
import { GET as getDocument } from '../src/app/api/documents/[docId]/route.ts';
import { GET as getPhoto } from '../src/app/api/attendance/photo/[key]/route.ts';
import { GET as getAttachment } from '../src/app/api/leave/attachments/[key]/route.ts';
import { POST as uploadAttachment } from '../src/app/api/leave/attachments/route.ts';
import { DELETE as cancelLeave } from '../src/app/api/leave/requests/[id]/decision/route.ts';
import { ROUTE_RULES } from '../src/lib/route-manifest.ts';

const owner = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL']! }),
});

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const APP_DIR = join(dirname(fileURLToPath(import.meta.url)), '../src/app');
const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

function findRouteFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...findRouteFiles(fullPath));
    else if (entry.name === 'route.ts') files.push(fullPath);
  }
  return files;
}

function routePath(file: string): string {
  const path = relative(APP_DIR, dirname(file)).split(sep).join('/');
  return `/${path}`;
}

function exportedMethods(source: string): string[] {
  return HTTP_METHODS.filter(
    (method) =>
      new RegExp(`export\\s+const\\s+${method}\\s*=`).test(source) ||
      new RegExp(`export\\s+(async\\s+)?function\\s+${method}\\s*\\(`).test(source),
  );
}

const discoveredRoutes = findRouteFiles(APP_DIR).flatMap((file) => {
  const path = routePath(file);
  return exportedMethods(readFileSync(file, 'utf8')).map((method) => ({ routeId: `${method} ${path}`, path }));
});

const PLAN = `ownership-routes-${randomUUID()}`;
const TENANT = randomUUID();
const TENANT_CODE = `t-own-${TENANT.slice(0, 8)}`;
const ACTOR_USER = randomUUID();
const OTHER_USER = randomUUID();
const ACTOR_EMPLOYEE = randomUUID();
const OTHER_EMPLOYEE = randomUUID();
const DOCUMENT = randomUUID();
const PUNCH = randomUUID();
const PHOTO_KEY = `${randomUUID()}.jpg`;
const LEAVE_TYPE = randomUUID();
const LEAVE_REQUEST = randomUUID();
let attachmentKey = '';

const ACTOR_EMAIL = `actor-${TENANT.slice(0, 8)}@ownership.test`;
const OTHER_EMAIL = `other-${TENANT.slice(0, 8)}@ownership.test`;

const isDynamicPath = (path: string): boolean => path.split('/').some((segment) => /^\[[^/]+\]$/.test(segment));
const isScoped = (routeId: string, path: string): boolean => {
  const permission = ROUTE_RULES[routeId]?.permission;
  return isDynamicPath(path) && Boolean(permission?.endsWith('.own') || permission?.endsWith('.team'));
};

/** No current scoped dynamic route is exempt from a second-employee test. */
const OWNERSHIP_ALLOWLIST: Readonly<Record<string, string>> = {};

type Handler = (req: Request, nextCtx: { params: Promise<Record<string, string>> }) => Promise<Response>;

async function tokenFor(userId: string, email: string): Promise<string> {
  const row = await owner.accessVersion.findUnique({ where: { userId }, select: { version: true } });
  return issueAccessToken({
    userId,
    tenantId: TENANT,
    tenantCode: TENANT_CODE,
    email,
    accessVersion: row?.version ?? 0,
  });
}

async function call(
  handler: Handler,
  userId: string,
  email: string,
  method: string,
  path: string,
  params: Record<string, string>,
  body?: BodyInit,
): Promise<Response> {
  const response = await handler(
    new Request(`http://localhost${path}`, {
      method,
      headers: { authorization: `Bearer ${await tokenFor(userId, email)}` },
      body: body ?? null,
    }),
    { params: Promise.resolve(params) },
  );
  return response;
}

const ownershipCases = [
  {
    routeId: 'GET /api/documents/[docId]',
    expectedStatus: 403,
    expectedCode: 'PERMISSION_DENIED',
    invoke: () => call(getDocument, ACTOR_USER, ACTOR_EMAIL, 'GET', '/api/documents/other', { docId: DOCUMENT }),
  },
  {
    routeId: 'GET /api/attendance/photo/[key]',
    expectedStatus: 403,
    expectedCode: 'PERMISSION_DENIED',
    invoke: () => call(getPhoto, ACTOR_USER, ACTOR_EMAIL, 'GET', '/api/attendance/photo/other', { key: PHOTO_KEY }),
  },
  {
    routeId: 'GET /api/leave/attachments/[key]',
    expectedStatus: 404,
    expectedCode: 'NOT_FOUND',
    invoke: () => call(getAttachment, ACTOR_USER, ACTOR_EMAIL, 'GET', '/api/leave/attachments/other', { key: attachmentKey }),
  },
  {
    routeId: 'DELETE /api/leave/requests/[id]/decision',
    expectedStatus: 403,
    expectedCode: 'PERMISSION_DENIED',
    invoke: () => call(cancelLeave, ACTOR_USER, ACTOR_EMAIL, 'DELETE', '/api/leave/requests/other', { id: LEAVE_REQUEST }),
  },
] as const;

const storagePathFor = (key: string): string => {
  const configured = process.env['LEAVE_ATTACHMENT_STORAGE_DIR'] ?? './.storage/leave-attachments';
  const root = isAbsolute(configured) ? configured : resolve(REPO_ROOT, configured);
  return join(root, key.slice(0, 2), key);
};

beforeAll(async () => {
  await owner.plan.create({
    data: {
      code: PLAN,
      name: 'Ownership route test',
      modules: { create: [{ moduleCode: 'employee' }, { moduleCode: 'attendance' }, { moduleCode: 'leave' }] },
    },
  });
  await owner.tenant.create({
    data: { id: TENANT, code: TENANT_CODE, name: 'Ownership route test', status: 'ACTIVE', planCode: PLAN },
  });
  await owner.tenantModule.createMany({
    data: [
      { tenantId: TENANT, moduleCode: 'employee', status: 'ENABLED' },
      { tenantId: TENANT, moduleCode: 'attendance', status: 'ENABLED' },
      { tenantId: TENANT, moduleCode: 'leave', status: 'ENABLED' },
    ],
  });

  const role = await owner.role.create({
    data: {
      tenantId: TENANT,
      code: `ownership-${TENANT.slice(0, 8)}`,
      name: 'Ownership test employee',
      permissions: {
        create: [
          { tenantId: TENANT, permissionCode: 'employee.employee.read.own' },
          { tenantId: TENANT, permissionCode: 'attendance.record.read.own' },
          { tenantId: TENANT, permissionCode: 'leave.request.read.own' },
          { tenantId: TENANT, permissionCode: 'leave.request.create.own' },
        ],
      },
    },
  });
  await owner.user.createMany({
    data: [
      { id: ACTOR_USER, tenantId: TENANT, email: ACTOR_EMAIL, fullName: 'Actor', passwordHash: 'x', status: 'ACTIVE' },
      { id: OTHER_USER, tenantId: TENANT, email: OTHER_EMAIL, fullName: 'Other employee', passwordHash: 'x', status: 'ACTIVE' },
    ],
  });
  await owner.userRole.createMany({
    data: [
      { tenantId: TENANT, userId: ACTOR_USER, roleId: role.id },
      { tenantId: TENANT, userId: OTHER_USER, roleId: role.id },
    ],
  });
  await owner.accessVersion.createMany({
    data: [
      { tenantId: TENANT, userId: ACTOR_USER, version: 1 },
      { tenantId: TENANT, userId: OTHER_USER, version: 1 },
    ],
  });
  await owner.employee.createMany({
    data: [
      {
        id: ACTOR_EMPLOYEE,
        tenantId: TENANT,
        employeeNumber: `ACTOR-${TENANT.slice(0, 8)}`,
        fullName: 'Actor',
        email: ACTOR_EMAIL,
        joinDate: new Date('2024-01-01'),
      },
      {
        id: OTHER_EMPLOYEE,
        tenantId: TENANT,
        employeeNumber: `OTHER-${TENANT.slice(0, 8)}`,
        fullName: 'Other employee',
        email: OTHER_EMAIL,
        joinDate: new Date('2024-01-01'),
      },
    ],
  });

  await owner.employeeDocument.create({
    data: {
      id: DOCUMENT,
      tenantId: TENANT,
      employeeId: OTHER_EMPLOYEE,
      kind: 'KTP',
      title: 'Other employee identity document',
      fileName: 'identity.pdf',
      storageKey: `${randomUUID()}.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: 16,
      uploadedBy: OTHER_USER,
    },
  });
  await owner.punchLog.create({
    data: {
      id: PUNCH,
      tenantId: TENANT,
      employeeId: OTHER_EMPLOYEE,
      type: 'IN',
      source: 'WEB',
      punchedAt: new Date('2026-12-01T01:00:00.000Z'),
      workDate: new Date('2026-12-01T00:00:00.000Z'),
      photoKey: PHOTO_KEY,
      dedupeKey: `ownership-${randomUUID()}`,
    },
  });
  await owner.leaveType.create({
    data: {
      id: LEAVE_TYPE,
      tenantId: TENANT,
      code: `OWN-${TENANT.slice(0, 8)}`,
      name: 'Ownership test leave',
      minServiceMonths: 0,
      deductFromBalance: false,
    },
  });
  await owner.leaveRequest.create({
    data: {
      id: LEAVE_REQUEST,
      tenantId: TENANT,
      requestNumber: `OWN-${TENANT.slice(0, 8)}`,
      employeeId: OTHER_EMPLOYEE,
      leaveTypeId: LEAVE_TYPE,
      startDate: new Date('2027-03-01'),
      endDate: new Date('2027-03-01'),
      totalDays: 1,
      reason: 'Ownership test request',
      status: 'PENDING',
      submittedAt: new Date('2026-12-01T00:00:00.000Z'),
    },
  });

  const form = new FormData();
  form.set('file', new File([Buffer.from('%PDF-1.7\nownership test')], 'medical-note.pdf', { type: 'application/pdf' }));
  const upload = await call(
    uploadAttachment,
    OTHER_USER,
    OTHER_EMAIL,
    'POST',
    '/api/leave/attachments',
    {},
    form,
  );
  expect(upload.status).toBe(201);
  const uploaded = (await upload.json()) as { storageKey: string };
  attachmentKey = uploaded.storageKey;

  await resetAccessCache(TENANT, ACTOR_USER);
  await resetAccessCache(TENANT, OTHER_USER);
});

afterAll(async () => {
  await owner.tenant.deleteMany({ where: { id: TENANT } });
  if (attachmentKey) {
    await unlink(storagePathFor(attachmentKey)).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    });
  }
  await owner.plan.delete({ where: { code: PLAN } });
  await owner.$disconnect();
  await disconnectAll();
  await disconnectRedis();
});

describe('dynamic scoped routes have second-employee refusal tests', () => {
  it('covers every dynamic route with an own or team permission', () => {
    const scopedIds = discoveredRoutes
      .filter((route) => isScoped(route.routeId, route.path))
      .map((route) => route.routeId);
    const covered = new Set([
      ...ownershipCases.map((testCase) => testCase.routeId),
      ...Object.keys(OWNERSHIP_ALLOWLIST),
    ]);
    expect(scopedIds.sort()).toEqual([...covered].sort());

    for (const [routeId, justification] of Object.entries(OWNERSHIP_ALLOWLIST)) {
      expect(justification.trim()).not.toBe('');
      expect(justification.split(/\r?\n/)).toHaveLength(1);
      expect(routeId).toContain('[');
    }
  });
});

describe('second employees cannot use scoped dynamic routes', () => {
  it.each(ownershipCases)('$routeId refuses an object owned by another employee', async (testCase) => {
    const response = await testCase.invoke();
    expect(response.status).toBe(testCase.expectedStatus);
    expect(await response.json()).toMatchObject({ error: { code: testCase.expectedCode } });
  });
});
