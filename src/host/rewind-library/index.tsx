// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context, PluginViewProps} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../shared/rewind-ui/navigation/contributions';
import {MotionProvider} from '../shared/rewind-ui/theme/motion';
import HomeContent from './HomeContent';
import MusicHistory from './MusicHistory';
import Favs from './Favs';
import OrderPage from './OrderPage';
import locales from '../shared/rewind-ui/locales';
import {SourcePlaylistPage} from './SourcePlaylistPage';

export const name = 'org.openrewind.rewind-library';
export const inject = ['ui', 'rewindUi', 'sources', 'catalogAccounts', 'queue', 'playback'];

function LibraryHome({ctx}: PluginViewProps) {
  return (
    <MotionProvider>
      <HomeContent
        navigation={{navigate: ctx.rewindUi.navigate, goBack: () => void ctx.ui.back()}}
      />
    </MotionProvider>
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
      registerRewindScreen(ctx, 'OrderPage', {title: locales.ORDER}, ({navigation}) => (
        <OrderPage navigation={navigation} />
      )),
    ];
  });
}
