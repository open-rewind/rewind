// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {build} from 'esbuild';
import {copyFile, mkdir, readFile, readdir, unlink, writeFile} from 'node:fs/promises';
import ts from 'typescript';
import {compileSource} from './compiler.mjs';
import {signPlugin} from './sign.mjs';
import path from 'node:path';
import process from 'node:process';
import {fileURLToPath} from 'node:url';

const output = process.argv[2];
const signingKey = await readFile(process.argv[3]);
await mkdir(output, {recursive: true});
// 移除上一版目录生成的插件，避免已下架的源码或签名包残留在 APK 中。
for (const file of await readdir(output))
  if (/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+\.(json|orp)$/.test(file))
    await unlink(path.join(output, file));
const catalogUrl = new URL('../../plugins/catalog.json', import.meta.url);
const catalog = [];
const defaults = [];
for (const {id, source, preinstall} of JSON.parse(await readFile(catalogUrl, 'utf8'))) {
  const compiled = compileSource(ts, await readFile(new URL(source, catalogUrl), 'utf8'));
  if (compiled.manifest.id !== id || catalog.some((entry) => entry.id === id))
    throw new Error('随附音源标识不匹配或重复：' + id);
  catalog.push(compiled.manifest);
  if (preinstall) defaults.push(id);
  await writeFile(path.join(output, id + '.orp'), signPlugin(compiled, signingKey));
}
await writeFile(path.join(output, 'source-catalog.json'), JSON.stringify(catalog));
await writeFile(path.join(output, 'source-defaults.json'), JSON.stringify(defaults));
await copyFile(
  new URL('../../LICENSES/QuickJS.txt', import.meta.url),
  path.join(output, 'QuickJS-LICENSE.txt'),
);
await build({
  stdin: {
    contents:
      "import ts from 'typescript'; import {compileSource} from './compiler.mjs'; export const compile = source => compileSource(ts, source);",
    resolveDir: path.dirname(fileURLToPath(import.meta.url)),
  },
  bundle: true,
  platform: 'browser',
  packages: 'bundle',
  external: [
    'node:*',
    'fs',
    'path',
    'os',
    'crypto',
    'perf_hooks',
    'source-map-support',
    'inspector',
  ],
  target: 'es2022',
  format: 'iife',
  globalName: 'RewindCompiler',
  minify: true,
  outfile: path.join(output, 'plugin-compiler.js'),
});
for (const name of ['LICENSE.txt', 'ThirdPartyNoticeText.txt']) {
  await copyFile(
    new URL('./node_modules/typescript/' + name, import.meta.url),
    path.join(output, 'typescript-' + name),
  );
}
