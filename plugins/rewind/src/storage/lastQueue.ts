import {getContext} from '../runtime';
import {fromTrack} from '../services/cordisTracks';

export default {
  async load() {
    const checkpoint = getContext().history.checkpoint();
    if (!checkpoint) return null;
    const tracks = checkpoint.tracks.map(fromTrack);
    return {tracks, index: checkpoint.index, api: tracks[checkpoint.index]?.api};
  },
  emit() {
    return getContext().history.restore();
  },
};
