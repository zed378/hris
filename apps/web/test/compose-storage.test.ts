import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

test('upload directories share the persistent volume archived by backup', () => {
  const file = fileURLToPath(new URL('../../../ops/docker-compose.yml', import.meta.url));
  const { services } = JSON.parse(execFileSync('docker', [
    'compose', '-f', file, '--profile', '*', 'config', '--no-interpolate', '--format', 'json',
  ], { encoding: 'utf8' }));

  const mount = { type: 'volume', source: 'hrms-storage', target: '/storage' };
  const shared = {
    PHOTO_STORAGE_DIR: '/storage/attendance-photos',
    LEAVE_ATTACHMENT_STORAGE_DIR: '/storage/leave-attachments',
  };
  type Service = { environment?: Record<string, string>; volumes?: unknown[] };
  for (const [name, service] of Object.entries<Service>(services)) {
    const dirs = Object.keys(service.environment ?? {}).filter(key => key.endsWith('_STORAGE_DIR'));
    if (!dirs.length && name !== 'web' && name !== 'worker') continue;
    expect(service.volumes ?? [], name).toContainEqual(expect.objectContaining(mount));
    expect(service.volumes, name).not.toContainEqual(expect.objectContaining({ ...mount, read_only: true }));
    for (const key of dirs) expect(service.environment?.[key]).toMatch(/^\/storage\//);
  }
  expect(services.web.environment).toMatchObject({ ...shared, DOCUMENT_STORAGE_DIR: '/storage/employee-documents' });
  expect(services.worker.environment).toMatchObject(shared);
  expect(services.backup.volumes).toContainEqual(expect.objectContaining({ ...mount, read_only: true }));
});
