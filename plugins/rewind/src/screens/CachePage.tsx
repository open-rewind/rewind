import {toast} from '../../../shared/rewind-ui/native/toast';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from '../../../shared/rewind-ui/components/Scrolling';
import * as components from '../../../shared/rewind-ui/components/index';
import icons from '../../../shared/rewind-ui/theme/icons';
import locales from '../../../shared/rewind-ui/locales/index';
import * as utils from '../../../shared/rewind-ui/utils/index';
import {errorMessage} from '../../../shared/rewind-ui/utils/types';
import * as files from '../../../shared/rewind-ui/storage/files';
import {native as audioControls} from '../../../shared/rewind-ui/native/audioPlayer';
import type {Navigation} from '../../../shared/rewind-ui/navigation/types';
interface State {
  maxCacheSize: number | null;
  cacheSize: number;
}
class CachePage extends React.PureComponent<{navigation: Pick<Navigation, 'goBack'>}, State> {
  mounted = false;
  state: State = {
    maxCacheSize: null,
    cacheSize: 0,
  };
  getCacheLimit = async () => {
    try {
      const maxCacheSize = await audioControls.getCacheLimit();
      if (this.mounted) this.setState({maxCacheSize});
    } catch (error) {
      toast('读取缓存设置失败：' + errorMessage(error));
    }
  };
  getCacheSize = async () => {
    try {
      const cacheSize = await files.getCurrentCache();
      if (this.mounted)
        this.setState({
          cacheSize,
        });
    } catch (error) {
      toast('读取缓存大小失败：' + errorMessage(error));
    }
  };
  setCacheLimit = async (megabytes: number) => {
    await audioControls.configureCacheSize(megabytes);
    await Promise.all([this.getCacheLimit(), this.getCacheSize()]);
  };
  removeSettings = async () => {
    try {
      await this.setCacheLimit(200);
    } catch (error) {
      toast('重置缓存设置失败：' + errorMessage(error));
    }
  };
  onSetCacheMax = async () => {
    try {
      const size = await utils.dialogs.showCacheSizePicker();
      if (size !== undefined) await this.setCacheLimit(size);
    } catch (error) {
      toast('保存缓存设置失败：' + errorMessage(error));
    }
  };
  onDelete = async () => {
    try {
      await files.clearCache();
      await this.getCacheSize();
    } catch (error) {
      toast('清理缓存失败：' + errorMessage(error));
    }
  };
  componentDidMount() {
    this.mounted = true;
    this.getCacheSize();
    this.getCacheLimit();
  }
  componentWillUnmount() {
    this.mounted = false;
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
            subtitle={maxCacheSize === null ? undefined : `${maxCacheSize}MB`}
            onPress={this.onSetCacheMax}
            showChevron={true}
          />
          <components.SettingItem
            title={locales.CACHE_SIZE}
            subtitle={files.bytesToSize(cacheSize)}
            onPress={this.onDelete}
            showChevron={true}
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
