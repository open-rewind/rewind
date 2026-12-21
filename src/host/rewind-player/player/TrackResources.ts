import type {Provider} from '../../shared/catalog-ui/services/providers';
import type {TrackFields, TrackId} from '../../shared/catalog-ui/services/track';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import {errorMessage, hasErrorCode} from '../../shared/rewind-ui/utils/types';
import {toast} from '../../shared/rewind-ui/native/toast';
import mediaStore from '../../shared/rewind-ui/native/mediaStore';
import type {PlayerProps} from '../../shared/rewind-ui/player/types';
import lyrics from './lyrics';

interface Host {
  isCurrent(request: number): boolean;
  setLyric: PlayerProps['setLyric'];
  setArtwork(url: string): void;
}

export default class TrackResources {
  private lyricRequest = 0;
  private lyricsAbort?: AbortController;
  constructor(private readonly host: Host) {}

  cancelLyrics() {
    this.lyricRequest++;
    this.lyricsAbort?.abort();
  }

  async loadLyrics(
    api: Provider,
    info: ReturnType<typeof extractFullInfo>,
    songItem: TrackFields,
    matchDeviceLyrics = false,
    provider?: 'lrclib',
  ) {
    this.cancelLyrics();
    const request = this.lyricRequest;
    const controller = new AbortController();
    this.lyricsAbort = controller;
    try {
      const result = await lyrics.getLyric({
        api,
        obj: info,
        songItem,
        signal: controller.signal,
        matchDeviceLyrics,
        provider,
      });
      if (request !== this.lyricRequest) return;
      if (api === 'local' && !matchDeviceLyrics && !result.lyric.length)
        this.host.setLyric([], false, undefined, 'request');
      else this.host.setLyric(result.lyric, result.hasTrans, result.sourceId);
    } catch (error) {
      if (request !== this.lyricRequest || hasErrorCode(error, 'ERR_CANCELED')) return;
      if (provider === 'lrclib') {
        this.host.setLyric([], false, undefined, 'lrclib-error');
        return;
      }
      this.host.setLyric(
        [],
        false,
        undefined,
        /Network|网络/i.test(errorMessage(error)) ? 'network' : 'error',
      );
    }
  }

  async loadArtwork(albumId: TrackId | undefined, song: TrackFields, request: number) {
    if (albumId == null) return;
    try {
      const image = await mediaStore.getArtWork(albumId);
      if (!this.host.isCurrent(request)) return;
      if (image) {
        const info = extractFullInfo({...song, img: image});
        this.host.setArtwork(info.img);
      }
    } catch (error) {
      if (this.host.isCurrent(request)) toast('本地封面加载失败：' + errorMessage(error));
    }
  }
}
