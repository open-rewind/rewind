// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context, PluginViewProps} from '@openrewind/core';
import {
  registerRewindScreen,
  registerRewindViews,
} from '../shared/rewind-ui/navigation/contributions';
import CommentPage from '../shared/catalog-ui/CommentPage';
import {MotionProvider} from '../shared/rewind-ui/theme/motion';
import {initializeTimers} from './player/timer';
import PlayerLayer from './player/PlayerLayer';
import LongPressModal from './modals/LongPressModal';
import DetailModal from './modals/DetailModal';
import CollectModal from './modals/CollectModal';
import SavePicModal from './modals/SavePicModal';
import {useOptionalService} from '../shared/rewind-ui/useOptionalService';

export const name = 'org.openrewind.rewind-player';
export const inject = ['ui', 'rewindUi', 'sources'];

function PlaybackView(props: PluginViewProps) {
  return (
    <MotionProvider>
      <PlayerLayer {...props} />
    </MotionProvider>
  );
}

function TrackMenus({ctx}: PluginViewProps) {
  const library = useOptionalService(ctx, 'musicLibrary');
  const offline = useOptionalService(ctx, 'offlineMusic');
  return (
    <MotionProvider>
      <LongPressModal />
      <DetailModal ctx={ctx} showLibraryActions={!!library && !!offline} />
      <CollectModal />
      <SavePicModal />
    </MotionProvider>
  );
}

export function apply(ctx: Context) {
  registerRewindViews(ctx, () => {
    const timers = initializeTimers(ctx);
    const menus = ctx.inject(['ui', 'rewindUi', 'sources', 'queue'], (scope) => {
      scope.ui.registerSlot('rewind.track-menus', {
        id: 'rewind.track-menus',
        component: TrackMenus,
      });
    });
    const player = ctx.inject(['queue', 'playback'], (scope) => {
      scope.ui.registerSlot('rewind.player', {id: 'rewind.player', component: PlaybackView});
    });
    return [
      registerRewindScreen(ctx, 'CommentPage', {title: '评论', accepts: () => true}, CommentPage),
      menus.dispose,
      async () => {
        await player.dispose();
        await timers();
      },
    ];
  });
}
