// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {generateKeyPairSync} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import process from 'node:process';

const {privateKey} = generateKeyPairSync('rsa', {modulusLength: 2048});
await writeFile(process.argv[2], privateKey.export({format: 'pem', type: 'pkcs8'}), {
  flag: 'wx',
  mode: 0o600,
});
