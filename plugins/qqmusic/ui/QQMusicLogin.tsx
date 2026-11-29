import React from 'react';
import {Keyboard, Modal, StyleSheet, View} from 'react-native';
import {WebView, type WebViewMessageEvent} from 'react-native-webview';
import AccountPage, {AccountAction} from '../../../src/host/shared/catalog-ui/AccountPage';
import {samePlaylistUser} from '../../../src/host/shared/catalog-ui/accounts';
import {QQMusic} from '../../../src/host/shared/catalog-ui/services';
import {
  acceptWebSession,
  getSession,
  getWebSession,
  logout,
  parseSession,
} from '../../../src/host/shared/catalog-ui/services/qqmusic/session';
import users from '../../../src/host/shared/catalog-ui/storage/users';
import {Input, PageContainer} from '../../../src/host/shared/rewind-ui/components';
import {emitter} from '../../../src/host/shared/rewind-ui/events';
import names from '../../../src/host/shared/rewind-ui/events/names';
import {
  qqMessage,
  type QQMessage,
} from '../../../src/host/shared/rewind-ui/features/account/loginMessages';
import {isPlatformEnabled} from '../../../src/host/shared/rewind-ui/features/account/platforms';
import locales from '../../../src/host/shared/rewind-ui/locales';
import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import type {ScreenProps} from '../../../src/host/shared/rewind-ui/navigation/types';
import {getContext} from '../../../src/host/shared/rewind-ui/runtime';
import type {NeteaseAccount} from '../../../src/host/shared/rewind-ui/storage/models';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import {palette} from '../../../src/host/shared/rewind-ui/theme/constants';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
import {readQQPlaylists} from './home';

const api = 'qqMusic';
const loginUrl = 'https://y.qq.com/n/ryqq/profile';

interface State {
  session?: NeteaseAccount | null;
  sessionError?: string;
  dialog?: 'web' | 'search';
  query: string;
  activity?: string;
}

export default class QQMusicLogin extends React.PureComponent<ScreenProps<'QQMusicLogin'>, State> {
  active = false;
  stop?: () => unknown;
  loginPending = false;
  state: State = {query: ''};

  componentDidMount() {
    this.active = true;
    const closeIfDisabled = () => {
      if (!isPlatformEnabled(api)) this.props.navigation.goBack();
    };
    this.stop = getContext().sources.subscribe(closeIfDisabled);
    if (isPlatformEnabled(api)) void this.loadSession();
    else closeIfDisabled();
  }

  componentWillUnmount() {
    this.active = false;
    this.stop?.();
  }

  loadSession = async () => {
    this.setState({session: undefined, sessionError: undefined});
    try {
      const session = await getSession();
      if (!this.active) return;
      const {loginProfile, profile} = users.snapshot(api);
      if (!session.musicKey) {
        if (loginProfile) {
          await users.clearLoginProfile(loginProfile, api);
          emitter.emit(names.UserLogined);
        }
        if (this.active) this.setState({session: null});
        return;
      }
      const identity = {userId: session.musicId};
      const saved = [loginProfile, profile].find((item) => samePlaylistUser(item, identity));
      if (this.active) this.setState({session: saved ?? identity});
      if (saved?.avatarUrl && saved.nickname && saved.nickname !== session.musicId) {
        if (!loginProfile || !samePlaylistUser(loginProfile, saved)) {
          await users.saveLoginProfile(saved, api);
          emitter.emit(names.UserLogined);
        }
      } else {
        await this.loadProfile(identity);
        emitter.emit(names.UserLogined);
      }
    } catch (error) {
      if (!this.active) return;
      if (this.state.session) toast(errorMessage(error));
      else this.setState({sessionError: errorMessage(error)});
    }
  };

  loadProfile = async (identity: NeteaseAccount) => {
    if (identity.userId == null) throw new Error(locales.ERROR);
    const response = await QQMusic.profile(identity.userId);
    if (!this.active) return;
    if (!response?.creator.headpic || !response.creator.nick)
      throw new Error('QQ 音乐账号资料缺少头像或昵称');
    const profile = {
      ...identity,
      avatarUrl: response.creator.headpic,
      nickname: response.creator.nick,
    };
    await users.saveLoginProfile(profile, api);
    if (this.active) this.setState({session: profile});
  };

  run = async (activity: string, action: () => Promise<void>, loginChanged = false) => {
    if (this.state.activity) return;
    this.setState({activity, dialog: undefined});
    try {
      await action();
      if (loginChanged) emitter.emit(names.UserLogined);
      else emitter.emit(names.PlaylistUserChanged, api);
    } catch (error) {
      if (this.active) toast(errorMessage(error));
    } finally {
      if (this.active) this.setState({activity: undefined});
    }
  };

  selectUser = ({userId}: NeteaseAccount) =>
    this.run(locales.FETCHING_PLAYLIST, async () => {
      if (userId == null) throw new Error(locales.PLAYLIST_FETCH_FAILED);
      const {profile, playlists} = await readQQPlaylists(QQMusic, userId);
      if (!this.active) return;
      await users.selectPlaylistUser(profile, api, playlists);
    });

  search = () => {
    const userId = this.state.query.trim();
    if (!/^\d+$/.test(userId)) return;
    Keyboard.dismiss();
    void this.selectUser({userId});
  };

  removeUser = (profile: NeteaseAccount) =>
    this.run(locales.REMOVE, () => users.removePlaylistUser(profile, api));

  logout = (switchAccount = false) =>
    this.run(
      locales.SIGNING_OUT,
      async () => {
        const session = this.state.session;
        if (!session) return;
        await logout();
        await users.clearLoginProfile(session, api);
        if (this.active) this.setState({session: null, dialog: switchAccount ? 'web' : undefined});
      },
      true,
    );

  onQQMusicMessage = async ({nickname, avatarUrl, cookies}: QQMessage) => {
    if (!this.active || this.state.dialog !== 'web' || this.loginPending) return;
    this.loginPending = true;
    try {
      const web = await getWebSession();
      if (!this.active || this.state.dialog !== 'web') return;
      const session = web.musicKey ? web : parseSession(cookies);
      if (!session.musicKey) return;
      const {musicId} = await acceptWebSession(session.cookies);
      const profile = {userId: musicId, nickname: nickname || musicId, avatarUrl};
      await users.saveLoginProfile(profile, api, true);
      if (this.active)
        this.setState({session: profile, dialog: undefined, activity: locales.FETCHING_PLAYLIST});
      try {
        await this.loadProfile(profile);
      } finally {
        emitter.emit(names.UserLogined);
        if (this.active) this.setState({activity: undefined});
      }
    } catch (error) {
      if (this.active) toast(errorMessage(error));
    } finally {
      this.loginPending = false;
    }
  };

  closeDialog = () => this.setState({dialog: undefined});

  render() {
    const {session, sessionError, query, dialog, activity} = this.state;
    const isWeb = dialog === 'web';
    return (
      <AccountPage
        title={locales.QQ_MUSIC}
        account={users.snapshot(api)}
        session={session}
        sessionError={sessionError}
        activity={activity}
        loginLabel={locales.WEB_LOGIN}
        goBack={this.props.navigation.goBack}
        login={() => this.setState({dialog: 'web'})}
        retrySession={this.loadSession}
        logout={this.logout}
        findUsers={() => this.setState({dialog: 'search'})}
        select={this.selectUser}
        refresh={this.selectUser}
        remove={this.removeUser}
      >
        {dialog && (
          <Modal animationType="fade" visible onRequestClose={this.closeDialog}>
            <PageContainer
              title={isWeb ? locales.WEB_LOGIN : locales.FIND_PUBLIC_PLAYLISTS}
              goBack={this.closeDialog}
              backIcon={{name: icons.WINDOW_CLOSE}}
            >
              {isWeb ? (
                <QQLoginWebView onMessage={this.onQQMusicMessage} />
              ) : (
                <View style={styles.form}>
                  <Input
                    accessibilityLabel={locales.INPUT_QQ_FETCH_PUBLIC_MIX}
                    placeholder={locales.INPUT_QQ_FETCH_PUBLIC_MIX}
                    value={query}
                    onChangeText={(value) => this.setState({query: value})}
                    onSubmitEditing={this.search}
                    keyboardType="number-pad"
                    returnKeyType="search"
                    style={styles.input}
                  />
                  <AccountAction
                    label={locales.SEARCH}
                    primary
                    disabled={!/^\d+$/.test(query.trim())}
                    onPress={this.search}
                  />
                </View>
              )}
            </PageContainer>
          </Modal>
        )}
      </AccountPage>
    );
  }
}

function QQLoginWebView({onMessage}: {onMessage(message: QQMessage): void}) {
  const receive = (event: WebViewMessageEvent) => {
    try {
      const result = qqMessage.safeParse(JSON.parse(event.nativeEvent.data));
      if (result.success) onMessage(result.data);
    } catch {
      // Ignore messages that do not belong to the login protocol.
    }
  };
  return (
    <WebView
      style={styles.web}
      source={{uri: loginUrl}}
      onMessage={receive}
      injectedJavaScript={injectedJavaScript}
      automaticallyAdjustContentInsets={false}
      javaScriptEnabled
      domStorageEnabled
      userAgent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    />
  );
}

const styles = StyleSheet.create({
  web: {flex: 1},
  form: {padding: 20, flexDirection: 'row', alignItems: 'stretch', gap: 10},
  input: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: palette.surface,
    fontSize: 16,
  },
});

const injectedJavaScript = `
  (function () {
    function message() {
      if (!/(^|\\.)y\\.qq\\.com$/.test(location.hostname)) return;
      var avatar = document.querySelector('#profileHead, .user__avator');
      var nickname = document.querySelector('.profile__name, .user__name_text');
      window.ReactNativeWebView.postMessage(JSON.stringify({
        avatarUrl: avatar ? avatar.src : '',
        nickname: nickname ? nickname.innerText : '',
        cookies: document.cookie
      }));
    }
    message();
    setInterval(message, 1000);
  })();
  true;
`;
