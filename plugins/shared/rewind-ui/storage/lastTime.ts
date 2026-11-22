import {getHistory, requireHistory} from './history';

export default {
  async get() {
    return (getHistory()?.checkpoint()?.positionMs ?? 0) / 1000;
  },
  save(seconds = 0) {
    return requireHistory().saveProgress(seconds * 1000);
  },
};
