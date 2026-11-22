// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context, PluginViewProps} from '@openrewind/core';
import {registerRewindScreen, registerRewindViews} from '../rewind/src/navigation/contributions';
import {MotionProvider} from '../rewind/src/theme/motion';
import HomeContent from './HomeContent';
import MusicHistory from './MusicHistory';
import Favs from './Favs';

export const manifest = {
  id: 'org.openrewind.rewind-library',
  name: '倒带音乐库',
  version: '1.0.0',
  apiVersion: 3,
} as const;
export const inject = ['ui', 'rewindUi', 'sources'];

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
    return [stopHome, history.dispose, registerRewindScreen(ctx, 'Favs', {title: '收藏'}, Favs)];
  });
}
