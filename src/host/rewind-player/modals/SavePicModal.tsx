import {subscribeModal} from '../../shared/rewind-ui/modals/commands';
import {toast} from '../../shared/rewind-ui/native/toast';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as ReactNativeAnimatable from 'react-native-animatable';
import rnFetchBlob from 'react-native-blob-util';
import * as constants from '../../shared/rewind-ui/theme/constants';
import * as paths from '../../shared/rewind-ui/storage/paths';
import locales from '../../shared/rewind-ui/locales/index';
import _mediaStore from '../../shared/rewind-ui/native/mediaStore';
import type {Subscription} from '../../shared/rewind-ui/events/Emitter';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
interface State {
  img?: string;
  song?: string;
  mainModalShow: boolean;
}
class SavePicModal extends React.PureComponent<Record<string, never>, State> {
  sub!: Subscription;
  state: State = {
    img: '',
    song: '',
    mainModalShow: false,
  };
  saveTo = async () => {
    const state = this.state;
    const {img, song} = state;
    try {
      if (!img) {
        throw new Error('封面地址为空');
      }
      const filename = `${song}_${Date.now()}`.replace(/[\\/:*?"<>|]/g, '_');
      const source = img.replace(/\?param=.+y.+/gi, '');
      await this.downloadSource(source, `${filename}.jpg`);
      this.onClosed();
    } catch (error) {
      toast(`${locales.SAVE_FAILED}：${errorMessage(error)}`);
    }
  };
  downloadSource = async (source: string, name: string) => {
    const temporary = `${paths.cache_dir}cover-${Date.now()}.jpg`;
    try {
      let path = source;
      if (source.startsWith('data:image/')) {
        await rnFetchBlob.fs.writeFile(temporary, source.slice(source.indexOf(',') + 1), 'base64');
        path = temporary;
      } else if (/^https?:/.test(source)) {
        const response = await rnFetchBlob
          .config({
            path: temporary,
          })
          .fetch('GET', source);
        const status = response.info().status;
        if (status < 200 || status >= 300) {
          throw new Error(`HTTP ${status}`);
        }
        path = temporary;
      }
      await _mediaStore.publish(path, name, 'image/jpeg', '封面');
    } finally {
      if (await rnFetchBlob.fs.exists(temporary)) {
        await rnFetchBlob.fs.unlink(temporary);
      }
    }
  };
  onClosed = () => {
    this.setState({
      img: '',
      mainModalShow: false,
    });
  };
  componentDidMount() {
    this.sub = subscribeModal('SavePicModal', (t) => {
      this.setState({
        img: t.img,
        song: t.song,
        mainModalShow: true,
      });
    });
  }
  componentWillUnmount() {
    this.sub.remove?.();
  }
  render() {
    const state = this.state;
    const {img} = state;
    return (
      <ReactNative.Modal
        animationType={'fade'}
        transparent={true}
        visible={this.state.mainModalShow}
        onRequestClose={this.onClosed}
      >
        <ReactNative.View style={g.container}>
          <ReactNative.TouchableWithoutFeedback onPress={this.onClosed}>
            <ReactNative.View style={[ReactNative.StyleSheet.absoluteFill]} />
          </ReactNative.TouchableWithoutFeedback>
          {img ? (
            <ReactNativeAnimatable.Image
              animation={'zoomIn'}
              source={{
                uri: img,
              }}
              style={g.img}
            />
          ) : null}
          <ReactNative.TouchableOpacity style={g.btn} onPress={this.saveTo}>
            <ReactNativeAnimatable.Text animation={'fadeInUp'}>
              {locales.SAVE}
            </ReactNativeAnimatable.Text>
          </ReactNative.TouchableOpacity>
        </ReactNative.View>
      </ReactNative.Modal>
    );
  }
}
const g = ReactNative.StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.9)',
  },
  btn: {
    marginTop: 25,
    alignItems: 'center',
    width: 100,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fff',
  },
  img: {
    width: 0.8 * constants.DEVICE_WIDTH,
    height: 0.8 * constants.DEVICE_WIDTH,
    borderRadius: 5,
  },
});
export default SavePicModal;
