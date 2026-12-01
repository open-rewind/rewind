import {storage} from '../../shared/rewind-ui/storage';
import {toast} from '../../shared/rewind-ui/native/toast';
import keys from '../../shared/rewind-ui/storage/keys';
import {readLyricFontSize} from '../../shared/rewind-ui/settings/preferences';
import {emitter} from '../../shared/rewind-ui/events';
import names from '../../shared/rewind-ui/events/names';

export default {
  save(key: string, data: boolean | number) {
    return storage
      .save({key, data})
      .then(() => {
        if (key === keys.lyricFontSize && typeof data === 'number')
          emitter.emit(names.LyricFontSizeChanged, data);
      })
      .catch((error) => toast('保存播放设置失败：' + error.message));
  },
  async loadAll() {
    const [lyricFontSize, showTrans] = await Promise.all([
      readLyricFontSize(),
      storage.load<boolean>({key: keys.showTrans}).catch((error) => {
        if (error instanceof Error && error.name === 'NotFoundError') return true;
        throw error;
      }),
    ]);
    return {lyricFontSize, showTrans};
  },
};
