// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context, PluginViewProps} from '@openrewind/core';
import {useState} from 'react';
import {StyleSheet, useWindowDimensions, View} from 'react-native';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../shared/rewind-ui/navigation/contributions';
import {MotionProvider} from '../shared/rewind-ui/theme/motion';
import HomeContent from './HomeContent';
import MusicHistory from './MusicHistory';
import Favs, {ChoiceRow, FavoriteAlbums} from './Favs';
import OrderPage from './OrderPage';
import locales from '../shared/rewind-ui/locales';
import {SourcePlaylistPage} from './SourcePlaylistPage';

export const name = 'org.openrewind.rewind-library';
export const inject = ['ui', 'rewindUi', 'sources', 'catalogAccounts', 'queue', 'playback'];

const sections = {albums: locales.FAVORITE_ALBUMS, playlists: locales.HOT_PLAYLISTS};

function LibraryHome({ctx}: PluginViewProps) {
  const [section, setSection] = useState<keyof typeof sections>('albums');
  const [showPlaylists, setShowPlaylists] = useState(false);
  const {width, fontScale} = useWindowDimensions();
  const columns = width >= 620 && fontScale < 1.4 ? 3 : width >= 320 && fontScale < 1.4 ? 2 : 1;
  const navigation = {navigate: ctx.rewindUi.navigate, goBack: () => void ctx.ui.back()};
  return (
    <MotionProvider>
      <ChoiceRow
        options={sections}
        value={section}
        onSelect={(next) => {
          setSection(next);
          if (next === 'playlists') setShowPlaylists(true);
        }}
      />
      <View style={section === 'albums' ? styles.section : styles.hidden}>
        <FavoriteAlbums navigation={navigation} columns={columns} />
      </View>
      {showPlaylists && (
        <View style={section === 'playlists' ? styles.section : styles.hidden}>
          <HomeContent navigation={navigation} />
        </View>
      )}
    </MotionProvider>
  );
}

const styles = StyleSheet.create({section: {flex: 1}, hidden: {display: 'none'}});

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
      registerRewindScreen(ctx, 'OrderPage', {title: locales.ORDER}, ({navigation}) => (
        <OrderPage navigation={navigation} />
      )),
    ];
  });
}
