// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Component} from 'cordis';

/** 完整插件与应用共享运行时；此模块解析器不提供代码沙箱。 */
export function evaluatePlugin(code: string, shared: Readonly<Record<string, unknown>>): Component {
  const module: {exports: unknown} = {exports: {}};
  const requireShared = (name: string) => {
    if (!Object.hasOwn(shared, name)) throw new Error('插件请求了未提供的共享模块：' + name);
    return shared[name];
  };
  const execute = new Function('require', 'module', 'exports', code);
  execute(requireShared, module, module.exports);
  const entry = module.exports;
  if (typeof entry !== 'object' || entry === null) throw new Error('插件模块必须导出 apply');
  if (!('apply' in entry) || typeof entry.apply !== 'function')
    throw new Error(
      '插件缺少 apply(ctx, config)：' +
        Object.entries(entry)
          .map(([key, value]) => `${key}=${typeof value}`)
          .join(', '),
    );
  return entry as Component;
}
