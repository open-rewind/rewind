// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, createPublicKey, verify} from 'node:crypto';
import {Buffer} from 'node:buffer';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import process from 'node:process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';

test('模板标签生成可验证的签名和索引，依赖进入包内', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'rewind-pack-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const source = await readFile(
    new URL('../../templates/music-source/source.ts', import.meta.url),
    'utf8',
  );
  await writeFile(
    path.join(dir, 'source.ts'),
    "import {title} from './title';\n" + source.replace("title: 'Jazz in Paris'", 'title'),
  );
  await writeFile(path.join(dir, 'title.ts'), "export const title = 'Jazz in Paris'");
  const pair = generateKeyPairSync('rsa', {modulusLength: 2048});
  await writeFile(
    path.join(dir, 'key.pem'),
    pair.privateKey.export({format: 'pem', type: 'pkcs8'}),
    {mode: 0o600},
  );
  const pack = (tag) =>
    promisify(execFile)(
      process.execPath,
      [
        fileURLToPath(new URL('./pack.mjs', import.meta.url)),
        'source.ts',
        'source.orp',
        'key.pem',
        'openrewind-index.json',
        tag,
      ],
      {cwd: dir},
    );
  await assert.rejects(pack('v2.0.0'), /标签与音源版本不一致/);
  await pack('v1.0.0');
  const envelope = JSON.parse(await readFile(path.join(dir, 'source.orp'), 'utf8'));
  const payload = Buffer.from(envelope.payload, 'base64');
  const key = createPublicKey({
    key: Buffer.from(envelope.publicKey, 'base64'),
    type: 'spki',
    format: 'der',
  });
  assert.equal(verify('sha256', payload, key, Buffer.from(envelope.signature, 'base64')), true);
  const {code, manifest} = JSON.parse(payload.toString());
  assert.match(code, /Jazz in Paris/);
  assert.doesNotMatch(code, /require\(["']\.\/title/);
  const index = JSON.parse(await readFile(path.join(dir, 'openrewind-index.json'), 'utf8'));
  assert.deepEqual(index.plugins, [
    {id: manifest.id, name: manifest.name, version: manifest.version, asset: 'source.orp'},
  ]);
});
