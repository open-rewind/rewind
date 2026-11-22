import React from 'react';
import {ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View} from 'react-native';
import type {ScreenProps, UserProfile} from '../../rewind/src/navigation/types';
import type {NeteaseAccount} from '../../rewind/src/storage/models';
import {PageContainer, Icon} from '../../rewind/src/components/index';
import Text from '../../rewind/src/components/Text';
import NeteaseQrLogin from './NeteaseQrLogin';
import {isPlatformEnabled} from '../../rewind/src/features/account/platforms';
import SearchUser from './SearchUser';
import {emitter} from '../../rewind/src/events/index';
import names from '../../rewind/src/events/names';
import locales from '../../rewind/src/locales/index';
import {toast} from '../../rewind/src/native/toast';
import {getContext} from '../../rewind/src/runtime';
import {Netease} from '../../rewind/src/services/index';
import {storage} from '../../rewind/src/storage/index';
import keys from '../../rewind/src/storage/keys';
import users from '../../rewind/src/storage/users';
import {COLORS} from '../../rewind/src/theme/constants';
import icons from '../../rewind/src/theme/icons';
import {errorMessage} from '../../rewind/src/utils/types';

interface State {
  profile: NeteaseAccount | null;
  dialog: 'qr' | 'search' | null;
  pending: 'playlist' | 'logout' | null;
}

export default class NeteaseLogin extends React.PureComponent<ScreenProps<'NeteaseLogin'>, State> {
  active = false;
  unsubscribeSources?: () => void;
  state: State = {profile: null, dialog: null, pending: null};

  componentDidMount() {
    this.active = true;
    const closeIfDisabled = () => {
      if (!isPlatformEnabled('netEase')) this.props.navigation.goBack();
    };
    const dispose = getContext().sources.subscribe(closeIfDisabled);
    this.unsubscribeSources = () => void dispose();
    if (!isPlatformEnabled('netEase')) {
      closeIfDisabled();
      return;
    }
    void this.loadProfile();
  }

  componentWillUnmount() {
    this.active = false;
    this.unsubscribeSources?.();
  }

  loadProfile = async () => {
    try {
      const accounts = await users.getUserInfo();
      if (this.active) this.setState({profile: accounts?.netEase ?? null});
    } catch (error) {
      if (this.active) toast(errorMessage(error));
    }
  };

  saveProfile = async (profile: UserProfile) => {
    if (!this.active || !isPlatformEnabled('netEase')) return;
    await users.saveUserStorage(profile, 'netEase');
    if (this.active) this.setState({profile});
    emitter.emit(names.UserLogined);
  };

  onLoggedIn = async (profile: UserProfile) => {
    await this.saveProfile(profile);
    if (!this.active || !isPlatformEnabled('netEase')) return;
    this.closeDialog();
    try {
      const response = await Netease.likelist(profile.userId);
      if (this.active && response.code === 200 && response.ids) {
        await users.saveUserLikeList(response.ids, 'netEase');
      }
    } catch (error) {
      if (this.active) toast('登录后的账号同步失败：' + errorMessage(error));
    }
  };

  onSelected = async (profile: UserProfile) => {
    this.setState({dialog: null, pending: 'playlist'});
    try {
      const response = await Netease.user_playlist(profile.userId);
      if (response.code !== 200 || !response.playlist?.length) {
        throw new Error(response.message || locales.PLAYLIST_FETCH_FAILED);
      }
      await this.saveProfile(profile);
    } catch (error) {
      if (this.active) toast(errorMessage(error));
    } finally {
      if (this.active) this.setState({pending: null});
    }
  };

  logout = async () => {
    this.setState({pending: 'logout'});
    try {
      const response = await Netease.login_out();
      if (response.code !== 200) throw new Error(response.message || locales.ERROR);
      await users.removeProvider(keys.userInfo, 'netEase');
      await users.removeProvider(keys.playlist, 'netEase');
      await users.removeProvider(keys.likelist, 'netEase');
      await storage.remove({key: keys.netEasePlaylistCache});
      if (this.active) this.setState({profile: null});
      emitter.emit(names.UserLogined);
    } catch (error) {
      if (this.active) toast(`退出失败：${errorMessage(error)}`);
    } finally {
      if (this.active) this.setState({pending: null});
    }
  };

  closeDialog = () => this.setState({dialog: null});

  render() {
    const {profile, dialog, pending} = this.state;
    const disabled = pending !== null;
    return (
      <PageContainer title={locales.NETEASE_MUSIC} goBack={this.props.navigation.goBack}>
        <ScrollView contentContainerStyle={styles.content}>
          {profile && (
            <View style={styles.profile}>
              {profile.avatarUrl ? (
                <Image source={{uri: profile.avatarUrl}} style={styles.avatar} />
              ) : (
                <Icon name={icons.ACCOUNT} size={24} style={styles.avatar} />
              )}
              <Text style={styles.nickname}>{profile.nickname || locales.NETEASE_ACCOUNT}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={locales.LOG_OUT}
                accessibilityState={{disabled, busy: pending === 'logout'}}
                disabled={disabled}
                onPress={this.logout}
                style={styles.logout}
              >
                {pending === 'logout' ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text>{locales.LOG_OUT}</Text>
                )}
              </Pressable>
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{disabled}}
            disabled={disabled}
            onPress={() => this.setState({dialog: 'qr'})}
            style={({pressed}) => [styles.button, styles.primary, pressed && styles.pressed]}
          >
            <Text style={[styles.buttonText, styles.primaryText]}>{locales.QR_LOGIN}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{disabled, busy: pending === 'playlist'}}
            accessibilityLabel={locales.FETCH_PLAYLIST}
            disabled={disabled}
            onPress={() => this.setState({dialog: 'search'})}
            style={({pressed}) => [styles.button, styles.secondary, pressed && styles.pressed]}
          >
            {pending === 'playlist' && <ActivityIndicator color="#fff" />}
            <Text style={styles.buttonText} accessibilityLiveRegion="polite">
              {pending === 'playlist' ? locales.FETCHING_PLAYLIST : locales.FETCH_PLAYLIST}
            </Text>
          </Pressable>
        </ScrollView>
        {dialog === 'qr' && (
          <NeteaseQrLogin onClose={this.closeDialog} onLoggedIn={this.onLoggedIn} />
        )}
        {dialog === 'search' && (
          <SearchUser isOpen onModalClose={this.closeDialog} onSelected={this.onSelected} />
        )}
      </PageContainer>
    );
  }
}

const styles = StyleSheet.create({
  content: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 440,
    paddingHorizontal: 24,
    paddingVertical: 28,
    gap: 12,
  },
  profile: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: COLORS.primaryAlpha10,
  },
  avatar: {width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.primaryAlpha10},
  nickname: {flex: 1, fontSize: 16, fontWeight: '600'},
  logout: {minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center'},
  button: {
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {backgroundColor: COLORS.primary},
  primaryText: {color: '#141414'},
  secondary: {borderWidth: 1, borderColor: COLORS.primaryAlpha50},
  buttonText: {fontSize: 16, fontWeight: '600', textAlign: 'center', flexShrink: 1},
  pressed: {opacity: 0.75},
});
