// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {useWindowDimensions} from 'react-native';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../shared/rewind-ui/navigation/contributions';
import {PageContainer} from '../shared/rewind-ui/components';
import type {ScreenProps} from '../shared/rewind-ui/navigation/types';
import LibraryHome from './LibraryHome';
import LibrarySongs from './LibrarySongs';
import HomeContent from './HomeContent';
import MusicHistory from './MusicHistory';
import Favs, {FavoriteAlbums} from './Favs';
import OrderPage from './OrderPage';
import locales from '../shared/rewind-ui/locales';
import {SourcePlaylistPage} from './SourcePlaylistPage';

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

function LibraryAlbums({navigation, route}: ScreenProps<'LibraryAlbums'>) {
  const {width, fontScale} = useWindowDimensions();
  const columns = width >= 620 && fontScale < 1.4 ? 3 : width >= 320 && fontScale < 1.4 ? 2 : 1;
  return (
    <PageContainer
      largeTitle
      title={locales.FAVORITE_ALBUMS}
      goBack={navigation.goBack}
      rightIcon={{
        name: 'heart-outline',
        accessibilityLabel: locales.FAVS,
        onPress: () => navigation.navigate('Favs'),
      }}
    >
      <FavoriteAlbums
        navigation={navigation}
        columns={columns}
        initialSource={route.params?.source}
      />
    </PageContainer>
  );
}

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
        title: '歌单',
        location: 'hidden',
        component: SourcePlaylistPage,
      }),
      registerRewindScreen(ctx, 'Favs', {title: '收藏'}, Favs),
      registerRewindScreen(ctx, 'LibrarySongs', {title: '资料库'}, LibrarySongs),
      registerRewindScreen(ctx, 'LibraryAlbums', {title: locales.FAVORITE_ALBUMS}, LibraryAlbums),
      registerRewindScreen(
        ctx,
        'LibraryPlaylists',
        {title: locales.HOT_PLAYLISTS},
        ({navigation, route}) => (
          <PageContainer largeTitle title={locales.HOT_PLAYLISTS} goBack={navigation.goBack}>
            <HomeContent navigation={navigation} create={route.params?.create} />
          </PageContainer>
        ),
      ),
      registerRewindScreen(ctx, 'OrderPage', {title: locales.ORDER}, ({navigation}) => (
        <OrderPage navigation={navigation} />
      )),
    ];
  });
}
