#!/usr/bin/env node
// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {createPrivateKey, createPublicKey, sign} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {basename} from 'node:path';
import process from 'node:process';
import {Buffer} from 'node:buffer';
import {build} from 'esbuild';
import ts from 'typescript';
import {inspectSource} from './compiler.mjs';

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
const key = createPrivateKey(await readFile(keyFile));
if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength < 2048) {
  throw new Error('签名需要至少 2048 位 RSA 私钥');
}
const payload = Buffer.from(JSON.stringify({manifest, code: result.outputFiles[0].text}));
const publicKey = createPublicKey(key).export({format: 'der', type: 'spki'});
await writeFile(
  output,
  JSON.stringify({
    format: 1,
    publicKey: publicKey.toString('base64'),
    payload: payload.toString('base64'),
    signature: sign('sha256', payload, key).toString('base64'),
  }),
);
if (indexFile) {
  const plugins = [
    {id: manifest.id, name: manifest.name, version: manifest.version, asset: basename(output)},
  ];
  await writeFile(indexFile, JSON.stringify({format: 1, plugins}, null, 2) + '\n');
}
