// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import * as ui from '../host/ui';
import * as storage from '../host/storage';
import * as music from '../host/music-services';
import * as queue from '../host/queue';
import * as playback from '../host/playback';
import * as media from '../host/media-engine';
import * as history from '../host/history';
import * as musicLibrary from '../host/music-library';
import * as offlineMusic from '../host/music-library/offline';
import * as layout from '../host/rewind';
import * as player from '../host/rewind-player';
import * as library from '../host/rewind-library';
import * as search from '../host/search';
import * as matching from '../host/cross-source';
import * as playlists from '../host/playlists';
import * as manager from '../host/plugin-manager';

export async function initializeHost(ctx: Context) {
  const modules = [
    ui,
    storage,
    music,
    queue,
    playback,
    history,
    musicLibrary,
    offlineMusic,
    layout,
    player,
    library,
    search,
    matching,
    playlists,
    manager,
  ];
  const fibers = modules.map((module) => ctx.extend({pluginId: module.name}).use(module));
  fibers.push(ctx.extend({pluginId: media.name}).use(media, media.Config.parse({})));
  await Promise.all(fibers.map((fiber) => fiber.await()));
}
