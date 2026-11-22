#!/usr/bin/env node
// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Buffer} from 'node:buffer';
import {copyFile, mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import process from 'node:process';
import {buildPlugin} from './pack-plugin.mjs';
import {signPlugin} from './sign.mjs';

const [outputRoot, keyFile, ...extra] = process.argv.slice(2);
if (!outputRoot || !keyFile || extra.length)
  throw new Error('用法：node build-runtime-fixtures.mjs androidTest-assets private.pem');
const directory = await mkdtemp(path.join(tmpdir(), 'rewind-runtime-fixtures-'));
try {
  const source = new URL('./fixtures/runtime-ui/', import.meta.url);
  await writeFile(
    path.join(directory, 'pixel.png'),
    Buffer.from(await readFile(new URL('pixel.png.base64', source), 'utf8'), 'base64'),
  );
  const output = path.join(outputRoot, 'runtime-fixtures');
  await mkdir(output, {recursive: true});
  const key = await readFile(keyFile);
  for (const name of ['driver', 'fixture']) {
    const entry = path.join(directory, name + '.tsx');
    await copyFile(new URL(name + '.tsx', source), entry);
    const compiled = await buildPlugin(entry);
    await writeFile(path.join(output, compiled.manifest.id + '.orp'), signPlugin(compiled, key));
  }
} finally {
  await rm(directory, {recursive: true, force: true});
}
