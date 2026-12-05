// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../shared/rewind-ui/navigation/contributions';
import {PageContainer} from '../shared/rewind-ui/components';
import LibraryHome from './LibraryHome';
import LibrarySongs from './LibrarySongs';
import HomeContent from './HomeContent';
import MusicHistory from './MusicHistory';
import OrderPage from './OrderPage';
import locales from '../shared/rewind-ui/locales';
import {SourceEntityPage, SourcePlaylistPage} from './SourceTracksPage';
import {AlbumScreen} from '../shared/catalog-ui/AlbumPage';
import ArtistPage from '../shared/catalog-ui/ArtistPage';
import UserPage from '../shared/catalog-ui/UserPage';
import {withSwipeTrackList} from '../shared/rewind-ui/features/tracks/SwipeTrackRow';

export const name = 'org.openrewind.rewind-library';
export const inject = [
  'ui',
  'rewindUi',
  'sources',
  'catalogAccounts',
  'queue',
  'playback',
  'musicLibrary',
];

export function apply(ctx: Context) {
  registerRewindViews(ctx, () => {
    const stopHome = ctx.ui.registerSlot('rewind.home', {
      id: 'music-library',
      component: LibraryHome,
    });
    const history = ctx.inject(['history'], (scope) => {
      registerRewindScreen(scope, 'MusicHistory', {title: '最近播放'}, ({navigation}) => (
        <MusicHistory navigation={navigation} />
      ));
    });
    return [
      stopHome,
      history.dispose,
      ctx.ui.registerPage({
        id: 'source-playlist',
        fullScreen: true,
        title: '歌单',
        location: 'hidden',
        component: SourcePlaylistPage,
      }),
      ctx.ui.registerPage({
        id: 'source-entity',
        title: '歌曲',
        location: 'hidden',
        fullScreen: true,
        component: SourceEntityPage,
      }),
      ctx.inject(['offlineMusic'], (scope) => {
        registerRewindScreen(
          scope,
          'ArtistPage',
          {title: locales.LIBRARY_ARTISTS},
          withSwipeTrackList(scope, ArtistPage),
        );
        registerRewindScreen(
          scope,
          'AlbumPage',
          {title: locales.ALBUM},
          withSwipeTrackList(scope, AlbumScreen),
        );
      }).dispose,
      registerRewindScreen(ctx, 'LibrarySongs', {title: '资料库'}, LibrarySongs),
      registerRewindScreen(ctx, 'UserPage', {title: '用户资料'}, UserPage),
      registerRewindScreen(
        ctx,
        'LibraryPlaylists',
        {title: locales.LIBRARY_PLAYLISTS},
        ({navigation, route}) => (
          <PageContainer largeTitle title={locales.LIBRARY_PLAYLISTS} goBack={navigation.goBack}>
            <HomeContent
              navigation={navigation}
              create={route.params?.create}
              sourceId={route.params?.sourceId}
            />
          </PageContainer>
        ),
      ),
      registerRewindScreen(ctx, 'OrderPage', {title: locales.ORDER}, ({navigation}) => (
        <OrderPage navigation={navigation} />
      )),
    ];
  });
}
