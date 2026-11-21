// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {expect, test} from '@jest/globals';
import type {ExtensionManifest} from '../../../packages/plugin-sdk';
import {parseExtensionView} from './view';

const main = {id: 'stations', title: 'Stations', actions: ['save']};
const detail = {id: 'night', title: 'Night', entry: false};
const manifest = {
  id: 'test.station',
  name: 'Stations',
  role: 'extension',
  apiVersion: 2,
  version: '1.0.0',
  permissions: {mediaHosts: []},
  pages: [main, detail],
} as const satisfies ExtensionManifest;

const view = {
  text: 'Stations',
  sections: [
    {id: 'night', title: 'Night', links: [{id: 'night', title: 'Jazz', pageId: detail.id}]},
  ],
};

test('分区列表可以打开同一插件声明的非入口页', () => {
  expect(parseExtensionView(view, manifest, main)).toEqual(view);
});

test.each(['settings', main.id])('拒绝页面列表链接到 %s', (pageId) => {
  const invalid = {
    ...view,
    sections: [{...view.sections[0], links: [{...view.sections[0].links[0], pageId}]}],
  };
  expect(() => parseExtensionView(invalid, manifest, main)).toThrow('此扩展的另一个页面');
});

test('拒绝同一分区中重复的列表入口标识', () => {
  const section = view.sections[0];
  expect(() =>
    parseExtensionView(
      {...view, sections: [{...section, links: [...section.links, ...section.links]}]},
      manifest,
      main,
    ),
  ).toThrow('列表入口标识重复');
});
