// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {OnlineProvider} from './services/providers';
import type {EntityKind} from './services/searchEntities';
import EntitySearchResults from './EntitySearchResults';

const sections: readonly {kind: EntityKind; title: string}[] = [
  {kind: 'singers', title: '歌手'},
  {kind: 'albums', title: '专辑'},
  {kind: 'playlists', title: '歌单'},
  {kind: 'mvs', title: 'MV'},
  {kind: 'users', title: '用户'},
];

export function registerCatalogSearch(ctx: Context, api: OnlineProvider) {
  return sections.map(({kind, title}, index) =>
    ctx.ui.registerSlot('music.search.results', {
      id: ctx.pluginId + '.' + kind,
      title,
      order: index + 1,
      component({params}) {
        const {query, activeIndex} = params as {query: string; activeIndex: number};
        return (
          <EntitySearchResults
            api={api}
            kind={kind}
            search={query}
            index={activeIndex}
            navigation={{navigate: ctx.rewindUi.navigate}}
          />
        );
      },
    }),
  );
}
