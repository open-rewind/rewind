#!/usr/bin/env node
// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {mkdir, readFile, readdir, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import process from 'node:process';
import {buildPlugin} from './pack-plugin.mjs';
import {signPlugin} from './sign.mjs';

const [catalogFile, outputRoot, keyFile, ...extra] = process.argv.slice(2);
if (!catalogFile || !outputRoot || !keyFile || extra.length)
  throw new Error('用法：node build-plugins.mjs catalog.json assets private.pem');
const output = path.join(outputRoot, 'plugins-v1');
const entries = JSON.parse(await readFile(catalogFile, 'utf8'));
const key = await readFile(keyFile);
const packages = [];
for (const {id, source, preinstall = true} of entries) {
  const compiled = await buildPlugin(path.resolve(path.dirname(catalogFile), source));
  if (compiled.manifest.id !== id || packages.some(({manifest}) => manifest.id === id))
    throw new Error('随附插件标识不匹配或重复：' + id);
  if (compiled.manifest.version !== '1.0.0')
    throw new Error('首版发布前，随附插件版本须为 1.0.0：' + id);
  packages.push({...compiled, preinstall, signed: signPlugin(compiled, key)});
}
await mkdir(output, {recursive: true});
for (const filename of await readdir(output)) {
  if (filename.endsWith('.orp')) await unlink(path.join(output, filename));
}
for (const {manifest, signed} of packages)
  await writeFile(path.join(output, manifest.id + '.orp'), signed);
await writeFile(
  path.join(output, 'catalog.json'),
  JSON.stringify(packages.map(({manifest}) => manifest)),
);
await writeFile(
  path.join(output, 'revisions.json'),
  JSON.stringify(
    Object.fromEntries(
      packages.map(({manifest, signed}) => [
        manifest.id,
        createHash('sha256').update(signed).digest('hex'),
      ]),
    ),
  ),
);
await writeFile(
  path.join(output, 'defaults.json'),
  JSON.stringify(packages.filter(({preinstall}) => preinstall).map(({manifest}) => manifest.id)),
);
