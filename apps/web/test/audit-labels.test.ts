import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { expect, it } from 'vitest';
import { auditActionLabels, auditEntityLabels } from '../src/lib/messages.ts';

function codes(node: ts.Expression): string[] {
  if (ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isConditionalExpression(node)) return [...codes(node.whenTrue), ...codes(node.whenFalse)];
  throw new Error(`Unresolved audit code in ${node.getSourceFile().fileName}: ${node.getText()}`);
}

it('labels every action and entity written by writeAudit', () => {
  const actions = new Set<string>();
  const entities = new Set<string>();
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      const entry = node.arguments[2];
      if (node.expression.text === 'auditExport' && entry) {
        for (const kind of codes(entry)) {
          actions.add(`${kind}.exported`);
          entities.add(kind);
        }
      }
      if (node.expression.text === 'writeAudit') {
        if (!entry || !ts.isObjectLiteralExpression(entry)) throw new Error(node.getText());
        for (const [key, values] of [['action', actions], ['entityType', entities]] as const) {
          const field = entry.properties.find((p) => p.name?.getText() === key);
          if (!field || !ts.isPropertyAssignment(field)) throw new Error(entry.getText());
          const value = field.initializer;
          if (ts.findAncestor(node, ts.isFunctionDeclaration)?.name?.text === 'auditExport' &&
              value.getText() === (key === 'action' ? '`${kind}.exported`' : 'kind')) continue;
          for (const code of codes(value)) values.add(code);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  for (const root of ['../../packages/core/src', '../../packages/db/src', 'src', '../worker/src', '../auth/src']) {
    for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(path) || path.endsWith('.test.ts')) continue;
      const text = readFileSync(join(root, path), 'utf8');
      if (/writeAudit|auditExport/.test(text)) visit(ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true));
    }
  }
  expect(actions.has('payroll.payslip.exported')).toBe(true);
  expect([...actions].filter((code) => !auditActionLabels.get(code))).toEqual([]);
  expect([...entities].filter((code) => !auditEntityLabels.get(code))).toEqual([]);
});
