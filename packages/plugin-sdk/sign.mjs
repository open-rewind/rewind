// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {createPrivateKey, createPublicKey, sign} from 'node:crypto';
import {Buffer} from 'node:buffer';

export function signPlugin(compiled, pem) {
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength < 2048)
    throw new Error('签名需要至少 2048 位 RSA 私钥');
  const payload = Buffer.from(JSON.stringify(compiled));
  return JSON.stringify({
    format: 1,
    publicKey: createPublicKey(key).export({format: 'der', type: 'spki'}).toString('base64'),
    payload: payload.toString('base64'),
    signature: sign('sha256', payload, key).toString('base64'),
  });
}
