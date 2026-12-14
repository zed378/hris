import { globSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { DataTable } from '../src/components/data-table.tsx';

const sources = globSync('src/**/*.{tsx,jsx}').map((file) => ({
  path: file.replaceAll('\\', '/'),
  source: readFileSync(file, 'utf8'),
}));

it('allows native tables only in DataTable', () => {
  const raw = sources.flatMap(({ path, source }) =>
    path === 'src/components/data-table.tsx'
      ? []
      : Array.from(source.matchAll(/<table\b/g), () => path),
  );
  expect(raw).toEqual([]);
});

it('gives each data table scoped column headers', () => {
  const tables = sources.flatMap(({ source }) => [
    ...source.matchAll(/<DataTable\b.*?<\/DataTable>/gs),
  ]);
  expect(tables.length).toBeGreaterThan(0);
  for (const [table] of tables) {
    expect(table).toMatch(/<thead\b[^>]*>.*?<th\b/s);
    expect(table).not.toMatch(/<th\b(?![^>]*\bscope="col")/);
  }
});

it('wraps the rendered table in a horizontal scroll container', () => {
  const html = renderToStaticMarkup(createElement(DataTable, null, createElement('tbody')));
  expect(html).toMatch(/<div class="[^"]*\boverflow-x-auto\b[^"]*"><table\b[^>]*><tbody>/);
});
