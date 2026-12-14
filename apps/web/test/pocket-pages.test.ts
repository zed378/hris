import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

function page(area: string) {
  return readFileSync(new URL(`../src/app/${area}/me/page.tsx`, import.meta.url), 'utf8');
}

it.each(['attendance', 'payroll'])('%s keeps one set of table rows across breakpoints', (area) => {
  const source = page(area);
  const collection = area === 'attendance' ? 'days' : 'detail.lines';
  expect(source.split(`${collection}.map(`)).toHaveLength(2);
  expect(source.match(/<tbody className="([^"]+)"/)?.[1]?.split(' ')).toContain('max-sm:[&>tr]:grid');
});

it.each(['attendance', 'leave', 'payroll'])('%s announces loading and load failures', (area) => {
  const source = page(area);
  expect(source).toMatch(/role="status"[^>]*>Memuat…/);
  expect(source).toMatch(/role="alert"[^>]*>[^<]*gagal dimuat/i);
});

it('matches phone labels to the daily columns and keeps HR decisions outside the table', () => {
  const source = page('attendance');
  const headers = [...source.matchAll(/<th scope="col"[^>]*>([^<]+)</g)].map((match) => match[1]);
  const labels = [...source.matchAll(/<span aria-hidden="true" className="[^"]*sm:hidden">([^<]+)</g)]
    .map((match) => match[1]);
  expect(headers).toEqual(['Tanggal', 'Status', 'Masuk', 'Pulang', 'Terlambat', 'Lembur']);
  expect(labels).toEqual(headers);
  const evidence = source.split('</DataTable>')[1];
  expect(evidence).toContain('Disetujui HR');
  expect(evidence).toContain('Ditolak HR');
  expect(evidence).toContain("punch.review === 'NEEDS_REVIEW'");
});
