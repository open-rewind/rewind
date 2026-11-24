import {Netease} from '../../../src/host/shared/catalog-ui/services';
import providers from '../../../src/host/shared/catalog-ui/services/providers';
import type {TrackFields} from '../../../src/host/shared/catalog-ui/services/track';
import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';

export async function recordPlayed(song: TrackFields, enabled: boolean) {
  if (song.api !== providers.netEase || !enabled) return;
  try {
    const response = await Netease.play_count(
      song.id!,
      (typeof song.album === 'object' ? song.album?.id : undefined) ||
        (!Array.isArray(song.al) ? song.al?.id : undefined),
      Math.floor(song.dt! / 1000),
    );
    if (response?.code !== 200) throw new Error('播放记录响应无效');
  } catch (error) {
    toast('记录播放次数失败：' + errorMessage(error));
  }
}
