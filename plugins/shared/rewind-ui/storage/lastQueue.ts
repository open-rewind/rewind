import {getHistory, requireHistory} from './history';
import {fromTrack} from '../../catalog-ui/services/cordisTracks';

export default {
  async load() {
    const checkpoint = getHistory()?.checkpoint();
    if (!checkpoint) return null;
    const tracks = checkpoint.tracks.map(fromTrack);
    return {tracks, index: checkpoint.index, api: tracks[checkpoint.index]?.api};
  },
  emit() {
    return requireHistory().restore();
  },
};
