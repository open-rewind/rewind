// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import type {OnlineProvider} from './services/providers';
import type {EntityKind} from './services/searchEntities';
import SearchSuggestions from '../../search/results/SearchSuggestions';
import type {SuggestionSource} from '../../search/results/SearchSuggestions';
import EntitySearchResults from './EntitySearchResults';

const sections: readonly {kind: EntityKind; title: string}[] = [
  {kind: 'singers', title: '歌手'},
  {kind: 'albums', title: '专辑'},
  {kind: 'playlists', title: '歌单'},
  {kind: 'mvs', title: 'MV'},
];

export function registerCatalogSearch(
  ctx: Context,
  api: OnlineProvider,
  suggestions: SuggestionSource,
) {
  const results = sections.map(({kind, title}, index) =>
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
  return [
    ...results,
    ctx.ui.registerSlot('music.search.suggestions', {
      id: ctx.pluginId,
      component({params}) {
        const {query, historyVersion, submit} = params as {
          query: string;
          historyVersion: number;
          submit(value: string): void;
        };
        return (
          <SearchSuggestions
            source={suggestions}
            query={query}
            historyVersion={historyVersion}
            focusing
            onSuggest={(item, section) => {
              if ('text' in item) submit(item.text);
              else if (section === 'songs') submit(item.name ?? '');
              else
                ctx.rewindUi.navigate(section === 'artists' ? 'ArtistPage' : 'AlbumPage', {
                  item,
                  api,
                });
            }}
          />
        );
      },
    }),
  ];
}
