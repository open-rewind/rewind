import {Netease, QQMusic} from '../../rewind/src/services';
import {getConsumerSignal, getContext} from '../../rewind/src/runtime';
import {emptyLyrics, readNeteaseLyrics, readQQLyrics} from '../../shared/catalog-ui/lyricData';
import type {TrackFields} from '../../rewind/src/services/track';
import type {Provider} from '../../rewind/src/services/providers';
import type {extractFullInfo} from '../../rewind/src/services/trackInfo';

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
