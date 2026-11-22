import {getContext} from '../runtime';

export default {
  async get() {
    return (getContext().history.checkpoint()?.positionMs ?? 0) / 1000;
  },
  save(seconds = 0) {
    return getContext().history.saveProgress(seconds * 1000);
  },
};
