import {getHistory, requireHistory} from './history';
import {fromTrack, sourceIds, toTrack} from '../services/cordisTracks';
import type {Provider} from '../services/providers';
import type {TrackFields} from '../services/track';

export default {
  async get(api: Provider) {
    const track = getHistory()?.last(sourceIds[api as keyof typeof sourceIds] ?? api);
    return track ? fromTrack(track) : false;
  },
  save(api: Provider | null, song: TrackFields) {
    return api ? requireHistory().record(toTrack(song, api)) : Promise.resolve();
  },
};
