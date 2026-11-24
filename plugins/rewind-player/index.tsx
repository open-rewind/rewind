// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context, PluginViewProps} from '@openrewind/core';
import {registerRewindViews} from '../shared/rewind-ui/navigation/contributions';
import {MotionProvider} from '../shared/rewind-ui/theme/motion';
import type {Settings} from '../shared/rewind-ui/settings/defaults';
import {initializeTimers} from './player/timer';
import PlayerLayer from './player/PlayerLayer';
import LongPressModal from './modals/LongPressModal';
import DetailModal from './modals/DetailModal';
import CollectModal from './modals/CollectModal';
import SavePicModal from './modals/SavePicModal';

export const manifest = {
  id: 'org.openrewind.rewind-player',
  name: '倒带播放器界面',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const inject = ['ui', 'rewindUi', 'sources'];

function PlaybackView(props: PluginViewProps) {
  return (
    <MotionProvider>
      <PlayerLayer {...props} />
    </MotionProvider>
  );
}

function TrackMenus({params}: PluginViewProps) {
  const {settings} = params as {settings: Settings};
  return (
    <MotionProvider>
      <LongPressModal />
      <DetailModal cloneThroughLinking={settings.cloneThroughLinking} isRound={settings.isRound} />
      <CollectModal />
      <SavePicModal />
    </MotionProvider>
  );
}

export function apply(ctx: Context) {
  registerRewindViews(ctx, () => {
    const timers = initializeTimers(ctx);
    const menus = ctx.ui.registerSlot('rewind.track-menus', {
      id: 'rewind.track-menus',
      component: TrackMenus,
    });
    const player = ctx.inject(['queue', 'playback'], (scope) => {
      scope.ui.registerSlot('rewind.player', {id: 'rewind.player', component: PlaybackView});
    });
    return [
      menus,
      async () => {
        await player.dispose();
        await timers();
      },
    ];
  });
}
