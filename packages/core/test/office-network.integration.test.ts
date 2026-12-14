import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { config as loadEnv } from 'dotenv';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

loadEnv({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });

import { disconnectAll, withTenant } from '@hrms/db';
import { checkOfficeNetwork } from '../src/attendance/index.ts';

const owner = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env['DATABASE_URL']! }),
});
const office = randomUUID();
const empty = randomUUID();
const tenants = [office, empty];

beforeAll(async () => {
  const plan = await owner.plan.findFirstOrThrow({ select: { code: true } });
  await owner.$transaction([
    owner.tenant.createMany({
      data: tenants.map((id) => ({
        id,
        code: `net-${id.slice(0, 18)}`,
        name: 'Office test',
        planCode: plan.code,
      })),
    }),
    owner.$executeRaw`
      INSERT INTO attendance.work_sites
        (id, tenant_id, code, name, latitude, longitude, updated_at, is_active, ip_ranges)
      VALUES
        (gen_random_uuid(), ${office}::uuid, 'HQ', 'HQ', 0, 0, now(), true,
          ARRAY['203.0.113.0/24', '2001:db8:1:2::/64']::inet[]),
        (gen_random_uuid(), ${office}::uuid, 'OLD', 'Old', 0, 0, now(), false,
          ARRAY['198.51.100.0/24']::inet[]),
        (gen_random_uuid(), ${empty}::uuid, 'NEW', 'New', 0, 0, now(), true, '{}'::inet[])
    `,
  ]);
});

afterAll(async () => {
  try {
    await owner.$transaction([
      owner.workSite.deleteMany({ where: { tenantId: { in: tenants } } }),
      owner.tenant.deleteMany({ where: { id: { in: tenants } } }),
    ]);
  } finally {
    await owner.$disconnect();
    await disconnectAll();
  }
});

function check(tenantId: string, ip: string, requestedTenant = tenantId) {
  return withTenant(tenantId, (tx) => checkOfficeNetwork(tx, requestedTenant, ip));
}

describe('checkOfficeNetwork on PostgreSQL', () => {
  it('distinguishes IPv4 addresses inside and outside a /24', async () => {
    expect(await check(office, '203.0.113.42')).toEqual({ configured: true, matched: true });
    expect(await check(office, '203.0.112.42')).toEqual({ configured: true, matched: false });
  });

  it('matches IPv6 inside a /64', async () => {
    expect(await check(office, '2001:db8:1:2::42')).toEqual({ configured: true, matched: true });
  });

  it('matches IPv4-mapped IPv6 against the IPv4 range', async () => {
    expect(await check(office, '::ffff:203.0.113.42')).toEqual({ configured: true, matched: true });
  });

  it('ignores a matching range on an inactive site', async () => {
    expect(await check(office, '198.51.100.42')).toEqual({ configured: true, matched: false });
  });

  it('reports an empty range list as unconfigured', async () => {
    expect(await check(empty, '203.0.113.42')).toEqual({ configured: false, matched: false });
  });

  it('hides another tenant’s ranges even when that tenant is explicitly requested', async () => {
    expect(await check(empty, '203.0.113.42', office)).toEqual({ configured: false, matched: false });
  });

  it('returns no match for an unparseable address', async () => {
    expect(await check(office, 'not-an-ip')).toEqual({ configured: true, matched: false });
  });
});
