import {Netease, QQMusic} from '../../shared/catalog-ui/services';
import {getConsumerSignal, getContext} from '../../shared/rewind-ui/runtime';
import {emptyLyrics, readNeteaseLyrics, readQQLyrics} from '../../shared/catalog-ui/lyricData';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import type {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';

function matchLyrics(song: TrackFields, api: Provider) {
  return getContext()
    .get('crossSource')
    ?.lyrics({...song, api}, {signal: getConsumerSignal()});
}

export default {
  async getLyric({
    api,
    obj,
    songItem,
  }: {
    api: Provider;
    obj: ReturnType<typeof extractFullInfo>;
    songItem: TrackFields;
  }) {
    const ref = songItem.sourceRef;
    const source = ref && getContext().sources.get(ref.sourceId);
    if (source?.lyrics && ref) {
      const signal = getConsumerSignal();
      const lyrics = await source.lyrics(ref.trackId, {signal});
      signal.throwIfAborted();
      return lyrics;
    }
    if (api === 'netEase')
      return (
        (await readNeteaseLyrics(Netease, songItem)) ??
        (await matchLyrics(songItem, api)) ??
        emptyLyrics()
      );
    if (api === 'qqMusic') return readQQLyrics(QQMusic, obj.uid!);
    if (api === 'local') return (await matchLyrics(songItem, api)) ?? emptyLyrics();
    return emptyLyrics();
  },
};
