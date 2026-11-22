// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
// 设备与作者工具共用此入口。ts 由各端传入，解析声明时不执行源码。
export function inspectSource(ts, source, standalone, filename = 'source.ts') {
  const file = ts.createSourceFile(filename, source, ts.ScriptTarget.ES2020, true);
  if (file.parseDiagnostics.length) {
    throw new Error(ts.flattenDiagnosticMessageText(file.parseDiagnostics[0].messageText, '\n'));
  }
  const manifests = [];
  for (const statement of file.statements) {
    if (standalone && ts.isImportDeclaration(statement) && !statement.importClause?.isTypeOnly) {
      throw new Error('单文件音源仅支持 import type');
    }
    if (!ts.isVariableStatement(statement)) continue;
    if (!statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    for (const decl of statement.declarationList.declarations) {
      if (ts.isIdentifier(decl.name) && decl.name.text === 'manifest') {
        if (!(statement.declarationList.flags & ts.NodeFlags.Const))
          throw new Error('manifest 需要 const');
        manifests.push(decl.initializer);
      }
    }
  }
  function literal(node) {
    if (!node) throw new Error('缺少声明值');
    if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return literal(node.expression);
    if (ts.isStringLiteral(node)) return node.text;
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
    if (ts.isObjectLiteralExpression(node)) {
      const result = Object.create(null);
      for (const property of node.properties) {
        if (
          !ts.isPropertyAssignment(property) ||
          !(ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))
        )
          throw new Error('声明字段须为字面量');
        const key = property.name.text;
        if (Object.hasOwn(result, key)) throw new Error('声明字段重复：' + key);
        result[key] = literal(property.initializer);
      }
      return result;
    }
    throw new Error('声明值须为字面量');
  }
  if (manifests.length !== 1) throw new Error('需要唯一的 export const manifest');
  return literal(manifests[0]);
}

export function compileSource(ts, source) {
  const manifest = inspectSource(ts, source, true);
  const result = ts.transpileModule(source, {
    compilerOptions: {target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS},
    reportDiagnostics: true,
  });
  if (result.diagnostics.length) {
    throw new Error(ts.flattenDiagnosticMessageText(result.diagnostics[0].messageText, '\n'));
  }
  return {manifest, code: result.outputText};
}
