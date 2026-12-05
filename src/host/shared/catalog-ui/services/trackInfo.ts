import providers from './providers';
import type {ArtworkSize, DisplayTrack, TrackFields} from './track';
import type {Provider} from './providers';
import {
  getAlbum,
  getAlias,
  getApi,
  getImg,
  getSinger,
  getSong,
  getTrackKey,
  getUid,
} from './trackFields';

export {getUid, getTrackKey};

export function extractBasicInfo(song: TrackFields = {}) {
  return {song: getSong(song), album: getAlbum(song), singer: getSinger(song)};
}

export function extractFullInfo(song: TrackFields = {}, size: ArtworkSize = 'small') {
  const api = getApi(song);
  return {
    ...extractBasicInfo(song),
    qqAlbumId: (typeof song.album === 'object' && song.album?.mid) || song.albummid,
    localAlbumId: song.albumId,
    api,
    alias: getAlias(song),
    uid: getUid(song),
    img: getImg(song, size, api),
  };
}

export function normalizeTrack<T extends TrackFields>(
  source: T,
  api: Provider = getApi(source),
): DisplayTrack<T> {
  const singers = getSinger(source);
  const provider = getApi(source, api);
  return {
    key: getTrackKey(source, api),
    api: provider,
    title: getSong(source),
    artists: Array.isArray(singers)
      ? singers.flatMap((artist) => (typeof artist.name === 'string' ? [artist.name] : []))
      : singers
        ? [singers]
        : [],
    album: getAlbum(source),
    artwork: getImg(source, 'small', provider),
    duration:
      source.dt ?? source.duration ?? (source.interval == null ? null : source.interval * 1000),
    source,
  };
}

export function extractSingerItem(song: TrackFields, api: Provider) {
  if (api === providers.netEase) return song.ar || song.artists;
  if (api === providers.qqMusic) return Array.isArray(song.singer) ? song.singer : undefined;
  return null;
}

export function extractSingerName(song: TrackFields, api: Provider) {
  return (
    extractSingerItem(song, api)
      ?.map((artist) => artist.name)
      .join('/') || ''
  );
}

export function extractAlbumItem(song: TrackFields, api: Provider) {
  const album = typeof song.album === 'object' ? song.album : undefined;
  if (api === providers.netEase) {
    const item = (!Array.isArray(song.al) && song.al) || album;
    const id = item?.id ?? song.albumId;
    if (id != null && id !== '') return {...item, id, name: getAlbum(song) || undefined};
  }
  if (api === providers.qqMusic) {
    const mid = album?.mid || song.albummid;
    if (mid) return {...album, mid, name: getAlbum(song) || undefined};
  }
}
