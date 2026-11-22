#!/usr/bin/env node
// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import {fileURLToPath} from 'node:url';
import {transformAsync} from '@babel/core';
import blockScoping from '@babel/plugin-transform-block-scoping';
import {build} from 'esbuild';
import ts from 'typescript';
import {inspectSource} from './compiler.mjs';
import {signPlugin} from './sign.mjs';

export const sharedModules = [
  'react',
  'react/jsx-runtime',
  'react/jsx-dev-runtime',
  'react-native',
  '@react-native-async-storage/async-storage',
  'cordis',
  '@openrewind/core',
  '@openrewind/music',
  'zod',
];

export function validateManifest(manifest) {
  const keys = Object.keys(manifest);
  if (
    keys.length !== 4 ||
    !keys.every((key) => ['id', 'name', 'version', 'apiVersion'].includes(key)) ||
    typeof manifest.id !== 'string' ||
    manifest.id.length > 128 ||
    !/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/.test(manifest.id) ||
    typeof manifest.name !== 'string' ||
    !manifest.name.trim() ||
    manifest.name.length > 100 ||
    typeof manifest.version !== 'string' ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(manifest.version) ||
    manifest.apiVersion !== 3
  ) {
    throw new Error('插件声明须包含有效的 id、name、version 和 apiVersion: 3');
  }
  return manifest;
}

export async function buildPlugin(entry) {
  const manifest = validateManifest(inspectSource(ts, await readFile(entry, 'utf8'), false, entry));
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: 'neutral',
    format: 'cjs',
    target: 'es2020',
    jsx: 'automatic',
    external: sharedModules,
    mainFields: ['react-native', 'browser', 'module', 'main'],
    conditions: ['react-native'],
    resolveExtensions: [
      '.android.tsx',
      '.native.tsx',
      '.tsx',
      '.android.ts',
      '.native.ts',
      '.ts',
      '.android.jsx',
      '.native.jsx',
      '.jsx',
      '.android.js',
      '.native.js',
      '.js',
      '.json',
    ],
    define: {'process.env.NODE_ENV': '"production"'},
    loader: {
      '.png': 'dataurl',
      '.jpg': 'dataurl',
      '.jpeg': 'dataurl',
      '.webp': 'dataurl',
      '.gif': 'dataurl',
    },
    metafile: true,
  });
  for (const output of Object.values(result.metafile.outputs)) {
    for (const dependency of output.imports) {
      if (dependency.external && !sharedModules.includes(dependency.path)) {
        throw new Error('宿主未公开此共享模块：' + dependency.path);
      }
    }
  }
  // Hermes 动态编译默认共享循环内的块级绑定；同时转换源码与 esbuild 导出 getter。
  const transformed = await transformAsync(result.outputFiles[0].text, {
    babelrc: false,
    configFile: false,
    sourceType: 'script',
    plugins: [blockScoping],
  });
  return {manifest, code: transformed.code};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [entry, output, keyFile, ...extra] = process.argv.slice(2);
  if (!entry || !output || !keyFile || extra.length)
    throw new Error('用法：node pack-plugin.mjs plugin.tsx plugin.orp private.pem');
  const compiled = await buildPlugin(entry);
  await writeFile(output, signPlugin(compiled, await readFile(keyFile)));
}
