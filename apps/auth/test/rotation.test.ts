import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { config } from 'dotenv';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { disconnectRedis, resetAccessCache } from '@hrms/cache';
import { disconnectAll } from '@hrms/db';
import { createAuthServer } from '../src/server.ts';

config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL']! }) });
const tenantId = randomUUID();
const userId = randomUUID();
const server = createAuthServer();
let base: string;

beforeAll(async () => {
  await new Promise<void>(ready => server.listen(0, '127.0.0.1', ready));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>(done => server.close(() => done()));
  await db.tenant.deleteMany({ where: { id: tenantId } });
  await resetAccessCache(tenantId, userId);
  await db.$disconnect();
  await disconnectAll();
  await disconnectRedis();
});

it('FR11 replaces oversized correlation IDs over HTTP', async () => {
  const response = await fetch(`${base}/health`, { headers: { 'x-correlation-id': 'x'.repeat(10240) } });
  expect(response.headers.get('x-correlation-id')?.length).toBe(36);
});

it('FR2 returns conflict without replacing the winning cookie', async () => {
  const code = `rotation-${tenantId.slice(0, 8)}`;
  await db.tenant.create({ data: { id: tenantId, code, name: code, status: 'ACTIVE', planCode: 'basic' } });
  await db.user.create({ data: { id: userId, tenantId, email: `${code}@example.test`, fullName: 'HR', passwordHash: 'x', status: 'ACTIVE' } });
  const raw = randomUUID();
  const tokenHash = createHash('sha256').update(raw).digest('hex');
  await db.refreshToken.create({ data: { tenantId, userId, tokenHash, familyId: randomUUID(), expiresAt: new Date(Date.now() + 60000) } });
  const rotate = () => fetch(`${base}/api/auth/refresh`, { method: 'POST', headers: { cookie: `hrms_rt=${raw}` } });
  const responses = await Promise.all([rotate(), rotate()]);
  expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
  const conflict = responses.find(r => r.status === 409)!;
  expect(conflict.headers.has('set-cookie')).toBe(false);
  expect(await conflict.json()).toMatchObject({ error: { code: 'CONFLICT' } });

  // P1-21: a replay just after the rotation is refused; a later one ends the session.
  const replay = await rotate();
  expect(replay.status).toBe(409);
  expect(replay.headers.has('set-cookie')).toBe(false);
  expect(await db.refreshToken.count({ where: { tenantId, revokedAt: null } })).toBe(2);
  await db.refreshToken.updateMany({ where: { tenantId }, data: { createdAt: new Date(Date.now() - 11_000) } });
  const late = await rotate();
  expect(late.status).toBe(401);
  expect(await late.json()).toMatchObject({ error: { code: 'TOKEN_REUSE_DETECTED' } });
  expect(await db.refreshToken.count({ where: { tenantId, revokedAt: null } })).toBe(0);
});
