// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {registerRewindScreen} from '../rewind-ui/navigation/contributions';
import type {OnlineProvider} from './services/providers';
import AlbumPage from './AlbumPage';
import ArtistPage from './ArtistPage';
import CommentPage from './CommentPage';
import LyricPage from './LyricPage';
import Playlist from './Playlist';
import Video from './Video';
import {registerCatalogSearch} from './search';
import {withSwipeTrackList} from '../rewind-ui/features/tracks/SwipeTrackRow';

export function registerCatalogViews(ctx: Context, api: OnlineProvider) {
  const accepts = (params: unknown) =>
    typeof params === 'object' && params !== null && 'api' in params && params.api === api;
  return [
    ...registerCatalogSearch(ctx, api),
    ctx.inject(['ui', 'rewindUi', 'sources', 'musicLibrary', 'offlineMusic'], (scope) => {
      registerRewindScreen(
        scope,
        'AlbumPage',
        {title: '专辑', accepts},
        withSwipeTrackList(scope, AlbumPage),
      );
      registerRewindScreen(
        scope,
        'ArtistPage',
        {title: '歌手', accepts},
        withSwipeTrackList(scope, ArtistPage),
      );
      registerRewindScreen(
        scope,
        'Playlist',
        {title: '歌单', accepts},
        withSwipeTrackList(scope, Playlist),
      );
    }).dispose,
    registerRewindScreen(ctx, 'CommentPage', {title: '评论', accepts}, CommentPage),
    registerRewindScreen(ctx, 'LyricPage', {title: '歌词', accepts}, LyricPage),
    registerRewindScreen(ctx, 'Video', {title: 'MV', accepts}, Video),
  ];
}
