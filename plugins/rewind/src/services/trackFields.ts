import providers from './providers';
import artwork from './artistInfo';
import type {ArtworkSize, TrackFields} from './track';
import type {Provider} from './providers';

export const getUid = (song: TrackFields) =>
  song.sourceRef?.trackId ?? song.songmid ?? song.mid ?? song.id;
export const getSong = (song: TrackFields) =>
  song.name || song.songname || song.song || song.title || song.filename;
export const getSinger = (song: TrackFields) => song.singer || song.artists || song.ar;
export const getAlias = (song: TrackFields) =>
  song.tns?.[0] || song.alias?.[0] || (song.transName ?? undefined);

export function getAlbum(song: TrackFields) {
  return (
    (typeof song.album === 'object' && song.album?.name) ||
    (!Array.isArray(song.al) && song.al?.name) ||
    song.albumname ||
    (typeof song.album === 'string' ? song.album : '')
  );
}

export function getApi(song: TrackFields, fallback?: Provider): Provider {
  if (song.sourceRef) {
    switch (song.sourceRef.sourceId) {
      case 'org.openrewind.netease':
        return providers.netEase;
      case 'org.openrewind.qqmusic':
        return providers.qqMusic;
      case 'org.openrewind.local':
        return providers.local;
      default:
        return song.sourceRef.sourceId;
    }
  }
  if (song.api) return song.api;
  if (fallback) return fallback;
  if (song.localAlbumId != null || song.albumId != null || song.path) return providers.local;
  if (
    song.qqAlbumId ||
    (typeof song.album === 'object' && song.album?.mid) ||
    song.albummid ||
    song.songmid ||
    song.mid
  )
    return providers.qqMusic;
  return providers.netEase;
}

export function getTrackKey(song: TrackFields, api: Provider = getApi(song)) {
  const provider = getApi(song, api);
  const sourceId =
    song.sourceRef?.sourceId ??
    (provider === 'netEase'
      ? 'org.openrewind.netease'
      : provider === 'qqMusic'
        ? 'org.openrewind.qqmusic'
        : provider === 'local'
          ? 'org.openrewind.local'
          : provider);
  const id =
    song.sourceRef?.trackId ?? (provider === providers.local ? song.path || song.id : getUid(song));
  return JSON.stringify([sourceId, id == null ? null : String(id)]);
}

export function getImg(song: TrackFields, size: ArtworkSize, api: Provider) {
  if (song.coverUrl) return song.coverUrl;
  if (api === 'netEase' || api === 'qqMusic' || api === 'local')
    return artwork[api as keyof typeof artwork](song, size) || '';
  return '';
}
