import {toast} from '../native/toast';
import * as appStorage from './../storage/index';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from './../components/Scrolling';
import * as components from '../components/index';
import providers from '../services/providers';
import icons from '../theme/icons';
import keys from '../storage/keys';
import locales from '../locales/index';
import * as utils from '../utils/index';
import * as types from '../utils/types';
import * as files from '../storage/files';
import type {Navigation} from '../navigation/types';
interface State {
  caches: {type: string; name: string; size: number}[];
  maxCacheSize: number;
  deleted: boolean;
  cacheSize: number | null;
  cacheError: string;
}
class CachePage extends React.PureComponent<{navigation: Pick<Navigation, 'goBack'>}, State> {
  mounted = false;
  state: State = {
    caches: [
      {
        type: providers.netEase,
        name: locales.NETEASE_MUSIC,
        size: 0,
      },
      {
        type: providers.qqMusic,
        name: locales.QQ_MUSIC,
        size: 0,
      },
    ],
    maxCacheSize: 200,
    deleted: false,
    cacheSize: null,
    cacheError: '',
  };
  saveStorageCacheSize = () => {
    const state = this.state;
    const e_maxCacheSize = state.maxCacheSize;
    if (state.deleted === false) {
      return appStorage.storage
        .save({
          key: keys.maxCacheSize,
          data: e_maxCacheSize,
        })
        .catch((error) => toast('保存缓存设置失败：' + error.message));
    }
  };
  getStorageCacheSize = () => {
    return appStorage.storage
      .load<number>({
        key: keys.maxCacheSize,
      })
      .then((maxCacheSize) => {
        if (this.mounted)
          this.setState({
            maxCacheSize,
          });
      })
      .catch((error) => {
        if (error.name !== 'NotFoundError') toast('读取缓存设置失败：' + error.message);
      });
  };
  getCacheSize = async () => {
    try {
      const cacheSize = await files.getCurrentCache();
      if (this.mounted)
        this.setState({
          cacheSize,
          cacheError: '',
        });
    } catch (error) {
      if (this.mounted)
        this.setState({
          cacheSize: null,
          cacheError: error instanceof Error ? error.message : String(error),
        });
    }
  };
  removeSettings = () => {
    return appStorage.storage
      .remove({
        key: keys.maxCacheSize,
      })
      .then(() => {
        this.setState({
          deleted: true,
          maxCacheSize: 200,
        });
        toast(locales.CACHE_SETTING_DONE);
      })
      .catch((error) => toast('重置缓存设置失败：' + error.message));
  };
  onSetCacheMax = async () => {
    const size = await utils.dialogs.showCacheSizePicker();
    if (types.isNumber(size) && size > 0) {
      this.setState({
        maxCacheSize: size,
      });
    }
  };
  onDelete = async () => {
    try {
      await files.clearCache();
      this.setState({
        cacheSize: 0,
      });
    } catch (error) {
      toast(`清理缓存失败：${error instanceof Error ? error.message : String(error)}`);
    }
  };
  componentDidMount() {
    this.mounted = true;
    this.getCacheSize();
    this.getStorageCacheSize();
  }
  componentWillUnmount() {
    this.mounted = false;
    this.saveStorageCacheSize();
  }
  render() {
    const state = this.state;
    const {cacheSize, maxCacheSize} = state;
    return (
      <components.PageContainer
        title={locales.CACHE}
        goBack={() => {
          return this.props.navigation.goBack();
        }}
        rightIcon={{
          name: icons.BACKUP_RESTORE,
          onPress: () => {
            return this.removeSettings();
          },
        }}
      >
        <reactNativeSpringScrollview.SpringScrollView style={g.scrollContainer}>
          <components.SettingItem
            title={locales.CACHE_MAX_SIZE}
            subtitle={`${maxCacheSize}MB`}
            onPress={this.onSetCacheMax}
            showChevron={true}
          />
          <components.SettingItem
            title={locales.CACHE_SIZE}
            subtitle={cacheSize === null ? state.cacheError : files.bytesToSize(cacheSize)}
            onPress={cacheSize === null ? this.getCacheSize : this.onDelete}
            showChevron={cacheSize !== null}
          />
        </reactNativeSpringScrollview.SpringScrollView>
      </components.PageContainer>
    );
  }
}
const g = ReactNative.StyleSheet.create({
  scrollContainer: {
    paddingHorizontal: 12,
  },
});
export default CachePage;
