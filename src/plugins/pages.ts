// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {SourceManifest} from '../../packages/plugin-sdk';
import type {Navigation} from '../navigation/types';
import dialogs from '../native/dialogs';

export function sourcePages(manifest: SourceManifest) {
  const pages = manifest.pages?.length
    ? manifest.pages
    : [{title: manifest.name, view: 'search' as const}];
  return pages.map(({title, view}) => ({id: manifest.id, name: title, view}));
}

export async function openSourcePage(
  navigation: Navigation,
  pages: ReturnType<typeof sourcePages>,
) {
  if (!pages.length) return navigation.navigate('Sources');
  let page = pages[0];
  if (pages.length > 1) {
    const choice = await dialogs.showPicker('选择入口', null, {
      items: pages.map((item, index) => ({label: item.name, index})),
    });
    if (choice.action !== 'positive') return;
    page = pages[choice.selectedItem.index];
  }
  navigation.navigate('SourceSearch', page);
}
