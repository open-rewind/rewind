// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import {officialCatalog} from '../../../src/host/shared/catalog-ui/services/officialCatalog';
import type {Track} from '@openrewind/music';
import {createRequestScope} from '../../../src/host/shared/requests';
import {
  fromTrack,
  getPlayerQueue,
  toTrack,
} from '../../../src/host/shared/catalog-ui/services/cordisTracks';
import {readLegacy} from '../../../src/host/shared/catalog-ui/accounts';
import type {defaultSettings} from '../../../src/host/shared/rewind-ui/settings/defaults';
import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
import keys from '../../../src/host/shared/rewind-ui/storage/keys';
import PersonalRadio from './PersonalRadio';
import {recordPlayed} from './playbackHistory';

export function registerRadio(ctx: Context) {
  const {queue, playback} = ctx;
  const requests = createRequestScope(ctx);
  let revision = 0;
  let selected = queue.snapshot().currentId;
  queue.subscribe(() => {
    const next = queue.snapshot().currentId;
    if (next !== selected) {
      selected = next;
      revision++;
    }
  });
  const radio = new PersonalRadio(
    {
      getQueue: () => getPlayerQueue(ctx),
      getRequest: () => revision,
      isPlayingRadio: () => playback.snapshot().entry?.track.catalogTrack?.isFM === true,
      play: ({data, index, api}) => {
        queue.replace(
          data.map((track) => toTrack(track, api)),
          index,
        );
        void playback.play().catch((error) => toast(errorMessage(error)));
      },
      clearQueue: () => queue.clear(),
    },
    (signal) =>
      requests.run((request) => {
        const catalog = officialCatalog(ctx.sources.get(ctx.pluginId));
        if (catalog?.kind !== 'netease') throw new Error('网易云音源未启用');
        return catalog.api.withSignal(request).personal_fm();
      }, signal),
  );
  ctx.provide('personalRadio', {load: radio.load, toggle: radio.toggle});
  const record = (track: Track) => recordPlayed(fromTrack(track), true);
  ctx.provide('playbackStatistics', {sourceId: ctx.pluginId, record});
  playback.onEnded(async (entry, {signal}) => {
    if (entry.track.ref.sourceId !== ctx.pluginId) return false;
    void requests
      .run(async (request) => {
        const settings = await readLegacy<typeof defaultSettings>(
          ctx.rewindUi.storage,
          keys.settings,
        );
        request.throwIfAborted();
        if (settings?.recordPlayCount?.on) await record(entry.track);
      })
      .catch((error) => {
        if (!signal.aborted) toast('记录播放次数失败：' + errorMessage(error));
      });
    if (
      !entry.track.catalogTrack?.isFM ||
      queue.snapshot().entries.at(-1)?.entryId !== entry.entryId
    )
      return false;
    await radio.load(signal);
    return true;
  });
  return radio;
}
