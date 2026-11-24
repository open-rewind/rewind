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
import {registerShortcut} from '../shared/catalog-ui/shortcuts';
import tabIcons from '../shared/rewind-ui/theme/tabIcons';
import locales from '../shared/rewind-ui/locales';

export const manifest = {
  id: 'org.openrewind.rewind-library',
  name: '倒带音乐库',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const inject = ['ui', 'rewindUi', 'sources', 'catalogAccounts'];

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
    const stopShortcuts = ctx.ui.declareSlot('rewind.shortcuts');
    const history = ctx.inject(['history'], (scope) => {
      registerRewindScreen(scope, 'MusicHistory', {title: '最近播放'}, ({navigation}) => (
        <MusicHistory navigation={navigation} />
      ));
      registerShortcut(
        scope,
        {id: 'history', title: locales.RECENT_PLAY, icon: tabIcons.HISTORY, order: 1},
        () => scope.ui.navigate('MusicHistory'),
      );
    });
    return [
      stopHome,
      stopShortcuts,
      history.dispose,
      registerRewindScreen(ctx, 'Favs', {title: '收藏'}, Favs),
      registerShortcut(ctx, {id: 'favs', title: locales.FAVS, icon: tabIcons.FAVS, order: 3}, () =>
        ctx.ui.navigate('Favs'),
      ),
      registerRewindScreen(ctx, 'OrderPage', {title: locales.ORDER}, ({navigation}) => (
        <OrderPage navigation={navigation} />
      )),
    ];
  });
}
