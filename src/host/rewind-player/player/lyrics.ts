import {Netease, QQMusic} from '../../shared/catalog-ui/services';
import {getConsumerSignal, getContext} from '../../shared/rewind-ui/runtime';
import {emptyLyrics, readNeteaseLyrics, readQQLyrics} from '../../shared/catalog-ui/lyricData';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import type {TrackLyrics} from '@openrewind/music';
import type {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';

function matchLyrics(song: TrackFields, api: Provider, signal = getConsumerSignal()) {
  return getContext()
    .get('crossSource')
    ?.lyrics({...song, api}, {signal});
}

export default {
  async getLyric({
    api,
    obj,
    songItem,
    signal,
    matchDeviceLyrics = false,
  }: {
    api: Provider;
    obj: ReturnType<typeof extractFullInfo>;
    songItem: TrackFields;
    signal?: AbortSignal;
    matchDeviceLyrics?: boolean;
  }): Promise<TrackLyrics> {
    const ref = songItem.sourceRef;
    const source = ref && getContext().sources.get(ref.sourceId);
    if (source?.lyrics && ref) {
      const request = signal ?? getConsumerSignal();
      const lyrics = await source.lyrics(ref.trackId, {signal: request});
      request.throwIfAborted();
      if (!lyrics.lyric.length && api !== 'netEase' && (api !== 'local' || matchDeviceLyrics))
        return (await matchLyrics(songItem, api, request)) ?? lyrics;
      return lyrics;
    }
    if (api === 'local' && !matchDeviceLyrics) return emptyLyrics();
    if (api === 'netEase')
      return (
        (await readNeteaseLyrics(signal ? Netease.withSignal(signal) : Netease, songItem)) ??
        (await matchLyrics(songItem, api, signal)) ??
        emptyLyrics()
      );
    if (api === 'qqMusic')
      return readQQLyrics(signal ? QQMusic.withSignal(signal) : QQMusic, obj.uid!, obj.song);
    return (await matchLyrics(songItem, api, signal)) ?? emptyLyrics();
  },
};
