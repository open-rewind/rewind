// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {OnlineProvider} from './services/providers';
import searchTypes from './services/searchTypes';
import EntitySearchResults from './EntitySearchResults';

export function registerCatalogSearch(ctx: Context, api: OnlineProvider) {
  return [
    ctx.ui.registerSlot('music.search.results', {
      id: ctx.pluginId + '.mvs',
      title: 'MV',
      component({params}) {
        const {query, active} = params as {query: string; active: boolean};
        return (
          <EntitySearchResults
            api={api}
            kind="mvs"
            search={query}
            index={active ? searchTypes.mvs : -1}
            navigation={{navigate: ctx.rewindUi.navigate}}
          />
        );
      },
    }),
  ];
}
