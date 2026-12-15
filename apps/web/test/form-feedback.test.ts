import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { mapValidation } from '../src/lib/messages.ts';

it('maps only submitted controls in display order and summarises unknown keys', () => {
  expect(mapValidation({
    code: 'VALIDATION_FAILED', status: 400,
    details: { email: ['private server text'], token: ['secret'], name: [
      { code: 'too_small', minimum: 3 }, { code: 'too_small', minimum: 3 },
    ] },
  }, ['name', 'email'])).toEqual({
    fields: new Map([['name', 'Minimal 3 karakter'], ['email', 'Periksa kembali isian ini.']]),
    summary: 'Periksa kembali isian ini.',
  });
});

it('keeps non-validation details out of fields and handles empty validation errors', () => {
  expect(mapValidation({ status: 400, code: 'VALIDATION_FAILED' }, []).summary)
    .toBe('Ada isian yang belum sesuai. Periksa kembali data Anda.');
  expect(mapValidation({ status: 404, code: 'NOT_FOUND', details: { name: ['private'] } }, ['name']).fields.size).toBe(0);
});

const excludedPages = new Set(['attendance/me/page.tsx', 'leave/me/page.tsx', 'payroll/me/page.tsx']);

it('routes page controls and async feedback through shared Field and Live components', () => {
  const violations = new Set<string>();
  const pages = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
    .map(path => path.replaceAll('\\', '/'))
    .filter(path => path.endsWith('page.tsx') && !excludedPages.has(path))
    .map(path => `src/app/${path}`);
  for (const path of [...pages, 'src/components/token-password-form.tsx', 'src/components/app-shell.tsx', 'src/components/refused-state.tsx']) {
    const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node) {
      if (ts.isCallExpression(node) && ['prompt', 'window.prompt'].includes(node.expression.getText())) {
        violations.add(`${path} field`);
      }
      const live = () => ts.findAncestor(node, p => ts.isJsxElement(p) && p.openingElement.tagName.getText() === 'Live');
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        if (['input', 'select', 'textarea'].includes(node.tagName.getText()) &&
            !ts.findAncestor(node, p => ts.isJsxElement(p) && p.openingElement.tagName.getText() === 'Field')) {
          violations.add(`${path} field`);
        }
        if (/\brole=["'](?:alert|status)|role=\{[^}]*['"](?:alert|status)|aria-live=/.test(node.attributes.getText())) violations.add(`${path} live role`);
      }
      const text = ts.isJsxText(node) || ts.isStringLiteral(node) && ts.isJsxExpression(node.parent) && !ts.isJsxAttribute(node.parent.parent);
      const outcome = text && /Memuat…|^\s*(?:berhasil|gagal|tersimpan[.!]|presensi tercatat|presensi tersimpan)|menunggu terkirim|\b(?:jadwal dibuat|karyawan tersimpan|baris tersimpan)\b/i.test(node.getText());
      const expression = ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent) &&
        (/^\{(?:\w+\.)?(?:error|message|pesan|failure|photoError|policyMsg|holidayMsg|refusalText|success|notice|decision|queued)(?:\.text)?\}$/.test(node.getText()) ||
          !node.getText().includes('<') && /unduhan\.error|outcome\.needsReview|['"](?:Memuat|Menyimpan|Memeriksa|Menyiapkan|Memproses|Mengunggah|Menghitung)…/.test(node.getText()));
      if ((outcome || expression) && !live()) {
        violations.add(`${path} message`);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
  expect([...violations]).toEqual([]);
});
