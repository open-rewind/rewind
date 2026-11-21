// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {build} from 'esbuild';
import {copyFile, mkdir} from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import {fileURLToPath} from 'node:url';

const output = process.argv[2];
await mkdir(output, {recursive: true});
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
