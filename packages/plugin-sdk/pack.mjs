#!/usr/bin/env node
// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {readFile, writeFile} from 'node:fs/promises';
import {basename} from 'node:path';
import process from 'node:process';
import {build} from 'esbuild';
import ts from 'typescript';
import {inspectSource} from './compiler.mjs';
import {signPlugin} from './sign.mjs';

const [entry, output, keyFile, indexFile, tag] = process.argv.slice(2);
if (!entry || !output || !keyFile)
  throw new Error('用法：rewind-pack source.ts plugin.orp private.pem');
const entrySource = await readFile(entry, 'utf8');
const manifest = inspectSource(ts, entrySource, false);
if (tag && tag !== 'v' + manifest.version) throw new Error('标签与音源版本不一致');
const result = await build({
  entryPoints: [entry],
  bundle: true,
  write: false,
  platform: 'neutral',
  format: 'cjs',
  target: 'es2020',
});
await writeFile(
  output,
  signPlugin({manifest, code: result.outputFiles[0].text}, await readFile(keyFile)),
);
if (indexFile) {
  const plugins = [
    {id: manifest.id, name: manifest.name, version: manifest.version, asset: basename(output)},
  ];
  await writeFile(indexFile, JSON.stringify({format: 1, plugins}, null, 2) + '\n');
}
