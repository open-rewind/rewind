// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context, PluginViewProps} from '@openrewind/core';
import {registerRewindViews} from '../shared/rewind-ui/navigation/contributions';
import {MotionProvider} from '../shared/rewind-ui/theme/motion';
import {initializeTimers} from './player/timer';
import PlayerLayer from './player/PlayerLayer';
import LongPressModal from './modals/LongPressModal';
import DetailModal from './modals/DetailModal';
import CollectModal from './modals/CollectModal';
import SavePicModal from './modals/SavePicModal';

export const name = 'org.openrewind.rewind-player';
export const inject = ['ui', 'rewindUi', 'sources'];

function PlaybackView(props: PluginViewProps) {
  return (
    <MotionProvider>
      <PlayerLayer {...props} />
    </MotionProvider>
  );
}

function TrackMenus() {
  return (
    <MotionProvider>
      <LongPressModal />
      <DetailModal />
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
