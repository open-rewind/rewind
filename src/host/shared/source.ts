// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicSource, SourceCollectionFavorite, SourcePlaylists} from '@openrewind/music';

export function scopeSource(source: MusicSource) {
  const requests = new Set<AbortController>();
  let active = true;
  const stop = () => {
    active = false;
    for (const controller of requests) controller.abort();
    requests.clear();
  };

  async function run<T>(signal: AbortSignal, task: (signal: AbortSignal) => Promise<T>) {
    if (!active) throw new Error('音源已停用');
    signal.throwIfAborted();
    const controller = new AbortController();
    const cancel = () => controller.abort(signal.reason);
    signal.addEventListener('abort', cancel);
    requests.add(controller);
    try {
      const result = await task(controller.signal);
      controller.signal.throwIfAborted();
      return result;
    } finally {
      signal.removeEventListener('abort', cancel);
      requests.delete(controller);
    }
  }

  const {
    lyrics,
    playlists,
    entityTracks,
    entities,
    albumDetails,
    artistDetails,
    userDetails,
    favorites,
  } = source;
  function collectionFavorite(
    favorite?: SourceCollectionFavorite,
  ): SourceCollectionFavorite | undefined {
    return (
      favorite && {
        has: (id, signal) => run(signal, (request) => favorite.has(id, request)),
        set: (id, liked, signal) => run(signal, (request) => favorite.set(id, liked, request)),
      }
    );
  }
  function playlistEdit(edit: SourcePlaylists['add']): SourcePlaylists['add'] {
    return (
      edit &&
      ((id, tracks, {signal}) =>
        run(signal, (request) => {
          if (!tracks.length || tracks.some((track) => track.sourceId !== source.id))
            throw new Error('请选择同一音源的歌曲');
          return edit.call(playlists, id, tracks, {signal: request});
        }))
    );
  }
  const value: MusicSource = {
    ...source,
    entities: entities && {
      kinds: entities.kinds,
      search: (kind, query, options) =>
        run(options.signal, (signal) => entities.search(kind, query, {...options, signal})),
    },
    albumDetails: albumDetails && {
      read: (id, signal) => run(signal, (request) => albumDetails.read(id, request)),
      favorite: collectionFavorite(albumDetails.favorite),
    },
    artistDetails: artistDetails && {
      read: (id, signal) => run(signal, (request) => artistDetails.read(id, request)),
      albums:
        artistDetails.albums &&
        ((id, signal) => run(signal, (request) => artistDetails.albums!(id, request))),
      videos:
        artistDetails.videos &&
        ((id, signal) => run(signal, (request) => artistDetails.videos!(id, request))),
      favorite: collectionFavorite(artistDetails.favorite),
    },
    userDetails: userDetails && {
      ...userDetails,
      read:
        userDetails.read &&
        ((id, signal) => run(signal, (request) => userDetails.read!(id, request))),
      playlists:
        userDetails.playlists &&
        ((id, signal) => run(signal, (request) => userDetails.playlists!(id, request))),
    },
    savedCollections:
      source.savedCollections &&
      ((kind, options) =>
        run(options.signal, (signal) => source.savedCollections!(kind, {...options, signal}))),
    favorites: favorites && {
      has: (track, options) =>
        run(options.signal, (signal) => {
          if (track.ref.sourceId !== source.id) throw new Error('歌曲不属于此音源');
          return favorites.has(track, {...options, signal});
        }),
      set:
        favorites.set &&
        ((track, liked, options) =>
          run(options.signal, (signal) => {
            if (track.ref.sourceId !== source.id) throw new Error('歌曲不属于此音源');
            return favorites.set!(track, liked, {...options, signal});
          })),
      list: (options) => run(options.signal, (signal) => favorites.list({...options, signal})),
    },
    comments: source.comments && {
      ...source.comments,
      setLiked:
        source.comments.setLiked &&
        ((track, id, liked, {signal}) =>
          run(signal, (request) => {
            if (track.ref.sourceId !== source.id) throw new Error('歌曲不属于此音源');
            return source.comments!.setLiked!(track, id, liked, {signal: request});
          })),
      list: (track, options) =>
        run(options.signal, (signal) => {
          if (track.ref.sourceId !== source.id) throw new Error('歌曲不属于此音源');
          return source.comments!.list(track, {...options, signal});
        }),
      post:
        source.comments.post &&
        ((track, text, {signal}) =>
          run(signal, (request) => {
            if (track.ref.sourceId !== source.id) throw new Error('歌曲不属于此音源');
            return source.comments!.post!(track, text, {signal: request});
          })),
    },
    entityTracks:
      entityTracks &&
      ((kind, id, {signal}) =>
        run(signal, (request) => entityTracks.call(source, kind, id, {signal: request}))),
    search(query, options) {
      return run(options.signal, (signal) => source.search(query, {...options, signal}));
    },
    resolve(trackId, options) {
      return run(options.signal, (signal) => source.resolve(trackId, {...options, signal}));
    },
    lyrics: lyrics
      ? (trackId, {signal}) =>
          run(signal, (request) => lyrics.call(source, trackId, {signal: request}))
      : undefined,
    playlists: playlists && {
      list: ({signal}) => run(signal, (request) => playlists.list({signal: request})),
      tracks: (id, {signal}) => run(signal, (request) => playlists.tracks(id, {signal: request})),
      favorite: collectionFavorite(playlists.favorite),
      create:
        playlists.create &&
        ((title, {signal}) =>
          run(signal, (request) => {
            const name = title.trim();
            if (!name) throw new Error('请输入歌单名称');
            return playlists.create!(name, {signal: request});
          })),
      add: playlistEdit(playlists.add),
      remove: playlistEdit(playlists.remove),
    },
  };
  return {value, stop};
}
