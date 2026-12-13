// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context, PluginViewProps} from '@openrewind/core';
import {createRef} from 'react';
import type Player from './player';
import type {Settings} from '../shared/rewind-ui/settings/defaults';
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

function TrackMenus({
  ctx,
  params,
  readLyrics,
}: PluginViewProps & {readLyrics: Player['readLyrics']}) {
  const library = useOptionalService(ctx, 'musicLibrary');
  const offline = useOptionalService(ctx, 'offlineMusic');
  const settings = (params as {settings?: Settings} | undefined)?.settings;
  return (
    <MotionProvider>
      <LongPressModal />
      <DetailModal
        ctx={ctx}
        showLibraryActions={!!library && !!offline}
        readLyrics={readLyrics}
        matchDeviceLyrics={settings?.matchDeviceLyrics}
        highContrast={settings?.increasePlayerContrast}
      />
      <CollectModal />
      <SavePicModal />
    </MotionProvider>
  );
}

export function apply(ctx: Context) {
  registerRewindViews(ctx, () => {
    const timers = initializeTimers(ctx);
    const current = createRef<Player>();
    const readLyrics: Player['readLyrics'] = (ref) => current.current?.readLyrics(ref);
    const menus = ctx.inject(['ui', 'rewindUi', 'sources', 'queue'], (scope) => {
      scope.ui.registerSlot('rewind.track-menus', {
        id: 'rewind.track-menus',
        component: (props) => <TrackMenus {...props} readLyrics={readLyrics} />,
      });
    });
    const player = ctx.inject(['queue', 'playback', 'backends'], (scope) => {
      scope.ui.registerSlot('rewind.player', {
        id: 'rewind.player',
        component: (props) => (
          <MotionProvider>
            <PlayerLayer {...props} playerRef={current} />
          </MotionProvider>
        ),
      });
    });
    return [
      registerRewindScreen(ctx, 'CommentPage', {title: '评论'}, CommentPage),
      menus.dispose,
      async () => {
        await player.dispose();
        await timers();
      },
    ];
  });
}
