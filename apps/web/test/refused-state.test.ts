import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { RefusedState } from '../src/components/refused-state.tsx';

const managerMenu = [{
  code: 'settings.subscription', label: 'Langganan & Modul', path: '/settings/subscription',
  icon: null, moduleCode: 'core', children: [],
}];

it.each([
  ['attendance', 'Presensi'],
  ['leave', 'Cuti'],
  ['employee', 'Data Karyawan'],
] as const)('offers subscription management only to eligible users for %s', (code, label) => {
  const refusal = { status: 402, code } as const;
  const render = (canManage: boolean) =>
    renderToStaticMarkup(createElement(RefusedState, { refusal, menu: canManage ? managerMenu : [] }));
  expect(render(true)).toContain('href="/settings/subscription"');
  const member = render(false);
  expect(member).toContain(label);
  expect(member).toContain(`href="/modules/${code}"`);
  expect(member).toContain('Hubungi pemilik akun');
  expect(member).not.toContain('/settings/subscription');
});

it('offers a way home without suggesting a purchase for denied access', () => {
  const html = renderToStaticMarkup(
    createElement(RefusedState, {
      refusal: { status: 403, code: 'attendance' },
      menu: managerMenu,
    }),
  );
  expect(html).toContain('Anda tidak memiliki akses ke halaman ini');
  expect(html).toContain('href="/"');
  expect(html).not.toContain('/settings/subscription');
});
