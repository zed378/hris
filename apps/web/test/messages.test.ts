import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ErrorCode, ErrorReason } from '@hrms/contracts';
import ts from 'typescript';
import { expect, it } from 'vitest';

const serverOnly = /^(auth-client|cidr|define-admin-route|define-route|iam-error|leave-error|openapi|punch-error|route-manifest|session-cookie|xlsx)\.ts$/;
const english = /\b(the|please|your|you|could|cannot|failed|error|invalid|required|missing|try|again|save|saved|delete|cancel|loading|success|successful|password|file|download|upload|not|found|something|wrong|request|denied|expired|sign in|log in|enabled|disabled|notifications|device|support|settings|network|unavailable|access|forbidden|unexpected|already|must|unable|retry|submit|select|enter|check|welcome|hello|this|that|with|from|are|was|has|have|is)\b/i;
const identifiers = new Set(['error', 'password', 'file', 'download', 'upload', 'denied', 'unavailable', 'failed', 'submit', 'select', 'loading', 'success', 'cancel', 'missing', 'delete']);

function scan(matches: (node: ts.Node) => boolean) {
  const hits: string[] = [];
  for (const dir of ['app', 'components', 'lib']) {
    const root = join('src', dir);
    for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(path) || /^(admin[/\\])?api[/\\]/.test(path) || (dir === 'lib' && serverOnly.test(path))) continue;
      const file = ts.createSourceFile(path, readFileSync(join(root, path), 'utf8'), ts.ScriptTarget.Latest, true);
      function visit(node: ts.Node) {
        if (matches(node)) hits.push(`${path}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${node.getText().trim().slice(0, 75)}`);
        ts.forEachChild(node, visit);
      }
      visit(file);
    }
  }
  return hits;
}

it('keeps generated leave notes in Indonesian and preserves HR adjustments', async () => {
  const { leaveLedgerNote } = await import('../src/lib/messages.ts');
  expect(leaveLedgerNote('HOLD', 'Held for CUTI-2026-1')).toBe('Ditahan untuk CUTI-2026-1');
  expect(leaveLedgerNote('CONSUME', 'Approved: CUTI-2026-1')).toBe('Disetujui: CUTI-2026-1');
  expect(leaveLedgerNote('RELEASE', 'Rejected: CUTI-2026-1')).toBe('Ditolak: CUTI-2026-1');
  expect(leaveLedgerNote('RELEASE', 'Cancelled: CUTI-2026-1')).toBe('Dibatalkan: CUTI-2026-1');
  expect(leaveLedgerNote('ADJUST', 'Approved: CUTI-2026-1')).toBe('Approved: CUTI-2026-1');
  const policies = readFileSync('src/app/leave/policies/page.tsx', 'utf8');
  expect(policies).not.toContain('{row.note}');
});

it('shows both attendance decisions to the employee', () => {
  const attendance = readFileSync('src/app/attendance/me/page.tsx', 'utf8');
  expect(attendance).toContain('Disetujui HR');
  expect(attendance).toContain('Ditolak HR');
});

it('does not promise acceptance before the attendance policy is applied', () => {
  expect(scan((node) => (ts.isJsxText(node) || ts.isStringLiteral(node)) &&
    /Presensi Anda tetap tercatat|Menolak tidak menghalangi|Presensi tetap dapat dilakukan tanpa/.test(node.text))).toEqual([]);
});

it('describes attendance devices in Indonesian', () => {
  expect(scan((node) => ts.isJsxText(node) && /fingerprint|face recognition/i.test(node.text))).toEqual([]);
});

it('keeps internal document paths and English location terminology out of tenant copy', () => {
  expect(scan((node) => (ts.isJsxText(node) || ts.isStringLiteral(node)) &&
    /docs\/PLAN\/|\bgeofence\b|template biometrik/i.test(node.text))).toEqual([]);
});

it('does not display the raw role list in the user table', () => {
  expect(scan((node) => ts.isCallExpression(node) && node.expression.getText() === 'user.roles.join')).toEqual([]);
});

it('keeps response messages out of pages, components and client helpers', () => {
  expect(scan((node) => {
    if (node.getSourceFile().fileName === 'messages.ts' && ts.findAncestor(node, (n) =>
      ts.isConstructorDeclaration(n) || (ts.isFunctionDeclaration(n) && n.name?.text === 'apiError'))) return false;
    if (ts.isPropertyAccessExpression(node)) return node.name.text === 'message';
    if (ts.isElementAccessExpression(node)) return ts.isStringLiteral(node.argumentExpression) && node.argumentExpression.text === 'message';
    return ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent) && (node.propertyName ?? node.name).getText() === 'message';
  })).toEqual([]);
});

it('has Indonesian copy for every contract code and reason', async () => {
  const { codeMessages, reasonMessages } = await import('../src/lib/messages.ts');
  for (const [keys, catalogue] of [[ErrorCode, codeMessages], [ErrorReason, reasonMessages]] as const) {
    for (const key of Object.values(keys)) {
      const text = (catalogue as Record<string, string>)[key];
      expect(text, key).toMatch(/[a-z]+ [a-z]+/i);
      expect(text, key).not.toMatch(english);
    }
  }
});

it('rejects common English words in client literals, template parts and JSX', () => {
  expect(scan((node) => {
    if (!(ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node) || ts.isJsxText(node))) return false;
    if (ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent)) return false;
    if (!ts.isJsxText(node) && (/^(\/|https?:|@\/|a\[href\])/.test(node.text) || identifiers.has(node.text.toLowerCase()))) return false;
    if (['retry-after', 'device-width', 'new-password', 'current-password', 'from', 'from-image', 'settings.subscription', 'useSession must be used inside <SessionProvider>'].includes(node.text)) return false;
    if (ts.findAncestor(node, (n) => ts.isJsxAttribute(n) && n.name.getText() === 'className')) return false;
    return english.test(node.text);
  })).toEqual([]);
});

it('uses only recognised details and local permission labels', async () => {
  const { messageFor, fieldMessages, apiError } = await import('../src/lib/messages.ts');
  const error = apiError(new Response(null, { status: 403 }), { error: {
    code: 'PERMISSION_CEILING', message: 'Forbidden', details: { permissions: ['leave.request.approve', 'other.code'] },
  } });
  expect(messageFor(error, [{ code: 'leave.request.approve', description: 'Menyetujui pengajuan cuti' }])).toBe('Anda tidak dapat memberikan izin yang tidak Anda miliki. Menyetujui pengajuan cuti');
  expect(messageFor({ ...error, details: { role: ['TENANT_OWNER'] } })).toContain('Hanya pemilik akun');
  expect(fieldMessages({ password: [{ code: 'too_small', minimum: 12 }], email: ['Invalid email'] })).toEqual({ password: ['Minimal 12 karakter'], email: ['Periksa kembali isian ini.'] });
  expect(messageFor({ status: 400, code: 'VALIDATION_FAILED', reason: 'PUNCH_EVIDENCE_REQUIRED', details: { missing: ['photo', 'location', 'unknown'] } })).toContain('lokasi dan foto');
  expect(messageFor({ status: 500, code: 'UNKNOWN', correlationId: 'ref-123' })).toBe('Terjadi kesalahan. Kode referensi: ref-123');
  expect(messageFor({ status: 403, code: 'PERMISSION_CEILING', details: { permissions: ['unknown.code'] } })).toBe('Anda tidak dapat memberikan izin yang tidak Anda miliki.');
  expect(messageFor({ status: 429, code: 'RATE_LIMITED', retryAfter: 61 })).toContain('2 menit');
  expect(messageFor({ status: 409, code: 'CONFLICT', reason: 'LEAVE_INSUFFICIENT_BALANCE', details: { available: ['0.5'], requested: ['2'] } })).toContain('0,5 hari');
  expect(messageFor({ status: 401, code: 'INVALID_CREDENTIALS', reason: 'ACCOUNT_NOT_LINKED' })).toBe('Data masuk tidak sesuai. Periksa kembali data Anda.');
});
