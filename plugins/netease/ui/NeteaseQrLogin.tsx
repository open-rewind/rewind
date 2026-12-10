import {themedStyles} from '../../../src/host/shared/rewind-ui/theme/useDisplayColors';
import {DisplayThemeContext} from '@openrewind/core';
import React from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import qrcode from 'qrcode-generator';
import Text from '../../../src/host/shared/rewind-ui/components/Text';
import locales from '../../../src/host/shared/rewind-ui/locales/index';
import {Netease} from '../../../src/host/shared/catalog-ui/services';
import type {UserProfile} from '../../../src/host/shared/rewind-ui/navigation/types';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';

interface Props {
  onClose(): void;
  onLoggedIn(profile: UserProfile): Promise<void>;
}

export default class NeteaseQrLogin extends React.PureComponent<
  Props,
  {image?: string; status: string; retry: boolean}
> {
  static contextType = DisplayThemeContext;

  state = {image: undefined as string | undefined, status: locales.QR_LOADING, retry: false};
  request = 0;
  timer?: ReturnType<typeof setTimeout>;

  componentDidMount() {
    this.create();
  }
  componentWillUnmount() {
    this.request++;
    clearTimeout(this.timer);
  }

  create = async () => {
    const request = ++this.request;
    clearTimeout(this.timer);
    this.setState({image: undefined, status: locales.QR_LOADING, retry: false});
    try {
      const result = await Netease.login_qr_key();
      if (request !== this.request) return;
      if (result.code !== 200 || !result.unikey)
        throw new Error(result.message || '获取二维码失败（' + result.code + '）');
      const code = qrcode(0, 'M');
      code.addData('https://music.163.com/login?codekey=' + encodeURIComponent(result.unikey));
      code.make();
      this.setState({image: code.createDataURL(6, 24), status: locales.QR_SCAN, retry: false});
      this.timer = setTimeout(() => this.poll(result.unikey!, request), 2000);
    } catch (error) {
      if (request === this.request) this.setState({status: errorMessage(error), retry: true});
    }
  };

  poll = async (key: string, request: number) => {
    try {
      const result = await Netease.login_qr_check(key);
      if (request !== this.request) return;
      if (result.code === 803) {
        const account = await Netease.acceptWebSession();
        if (request !== this.request) return;
        if (account.code !== 200 || !account.profile) throw new Error('登录确认后未取得账号资料');
        await this.props.onLoggedIn(account.profile);
        return;
      }
      if (result.code === 800) {
        this.setState({status: locales.QR_EXPIRED, retry: true});
        return;
      }
      if (result.code !== 801 && result.code !== 802)
        throw new Error(result.message || '扫码登录失败（' + result.code + '）');
      this.setState({status: result.code === 802 ? locales.QR_CONFIRM : locales.QR_SCAN});
      this.timer = setTimeout(() => this.poll(key, request), 2000);
    } catch (error) {
      if (request === this.request) this.setState({status: errorMessage(error), retry: true});
    }
  };

  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const styles = resolveStyles(themeColors);

    const {image, status, retry} = this.state;
    return (
      <Modal visible transparent animationType="fade" onRequestClose={this.props.onClose}>
        <ScrollView style={styles.backdrop} contentContainerStyle={styles.center}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.title}>
              {locales.QR_LOGIN}
            </Text>
            {image && !retry && (
              <Image
                accessible
                accessibilityLabel={locales.QR_LOGIN_CODE}
                source={{uri: image}}
                style={styles.image}
              />
            )}
            {!image && !retry && <ActivityIndicator color="#fff" />}
            <Text accessibilityLiveRegion="polite" style={styles.status}>
              {status}
            </Text>
            {retry && (
              <Pressable accessibilityRole="button" onPress={this.create} style={styles.retry}>
                <Text style={styles.retryText}>{locales.QR_REFRESH}</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={this.props.onClose}
              style={styles.action}
            >
              <Text>{locales.CLOSE_ACCOUNT_DIALOG}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </Modal>
    );
  }
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    backdrop: {flex: 1, backgroundColor: 'rgba(0,0,0,0.72)'},
    center: {flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24},
    dialog: {
      width: '100%',
      maxWidth: 344,
      padding: 20,
      gap: 12,
      alignItems: 'center',
      borderRadius: 20,
      backgroundColor: themeColors.bar,
    },
    title: {fontSize: 20, fontWeight: '600', color: themeColors.text},
    image: {width: '100%', maxWidth: 264, aspectRatio: 1},
    status: {textAlign: 'center', fontSize: 15, color: themeColors.secondaryText},
    action: {minHeight: 48, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center'},
    retry: {
      minHeight: 48,
      alignSelf: 'stretch',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 12,
      backgroundColor: themeColors.accent,
    },
    retryText: {fontWeight: '600', color: themeColors.onAccent},
  }),
);
