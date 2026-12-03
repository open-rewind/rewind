import React from 'react';
import {Modal, StyleSheet} from 'react-native';
import {WebView, type WebViewMessageEvent} from 'react-native-webview';
import AccountPage from '../../../src/host/shared/catalog-ui/AccountPage';
import {samePlaylistUser} from '../../../src/host/shared/catalog-ui/accounts';
import {
  acceptWebSession,
  beginAccountSwitch,
  getSession,
  getWebSession,
  logout,
  parseSession,
} from '../../../src/host/shared/catalog-ui/services/qqmusic/session';
import users from '../../../src/host/shared/catalog-ui/storage/users';
import {PageContainer} from '../../../src/host/shared/rewind-ui/components';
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
import type {MusicAccountProfile} from '@openrewind/music';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';

const api = 'qqMusic';
const loginUrl = 'https://y.qq.com/n/ryqq_v2/profile';

interface State {
  session?: MusicAccountProfile | null;
  sessionError?: string;
  dialog?: 'web';
  activity?: string;
}

export default class QQMusicLogin extends React.PureComponent<ScreenProps<'QQMusicLogin'>, State> {
  active = false;
  stop?: () => unknown;
  loginPending = false;
  state: State = {};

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
      const {loginProfile} = users.snapshot(api);
      if (!session.musicKey) {
        if (loginProfile) {
          await users.clearLoginProfile(api);
          emitter.emit(names.UserLogined, api);
        }
        if (this.active)
          this.setState({
            session: null,
            dialog: this.props.route?.params?.login ? 'web' : undefined,
          });
        return;
      }
      const identity = {userId: session.musicId};
      const saved = samePlaylistUser(loginProfile, identity) ? loginProfile : undefined;
      if (!saved) {
        await users.saveLoginProfile(identity, api);
        emitter.emit(names.UserLogined, api);
      }
      if (this.active) this.setState({session: saved ?? identity});
    } catch (error) {
      if (!this.active) return;
      if (this.state.session) toast(errorMessage(error));
      else this.setState({sessionError: errorMessage(error)});
    }
  };

  run = async (activity: string, action: () => Promise<void>) => {
    if (this.state.activity) return;
    this.setState({activity, dialog: undefined});
    try {
      await action();
      emitter.emit(names.UserLogined, api);
    } catch (error) {
      if (this.active) toast(errorMessage(error));
    } finally {
      if (this.active) this.setState({activity: undefined});
    }
  };

  logout = () =>
    this.run(locales.SIGNING_OUT, async () => {
      const session = this.state.session;
      if (!session) return;
      await logout();
      await users.clearLoginProfile(api);
      if (this.active) this.setState({session: null, dialog: undefined});
    });

  onQQMusicMessage = async ({nickname, avatarUrl, cookies}: QQMessage) => {
    if (!this.active || this.state.dialog !== 'web' || this.loginPending) return;
    this.loginPending = true;
    try {
      const web = await getWebSession();
      if (!this.active || this.state.dialog !== 'web') return;
      const session = web.musicKey ? web : parseSession(cookies);
      if (!session.musicKey) return;
      if (this.state.session && session.musicId === String(this.state.session.userId)) return;
      const {musicId} = await acceptWebSession(session.cookies);
      const profile = {
        userId: musicId,
        nickname: nickname?.trim() || undefined,
        avatarUrl: avatarUrl?.trim() || undefined,
      };
      await users.saveLoginProfile(profile, api);
      if (this.active) this.setState({session: profile, dialog: undefined});
      emitter.emit(names.UserLogined, api);
      if (this.active) this.props.navigation?.goBack();
    } catch (error) {
      if (this.active) toast(errorMessage(error));
    } finally {
      this.loginPending = false;
    }
  };

  closeDialog = () => this.setState({dialog: undefined});

  login = async () => {
    if (this.state.activity) return;
    try {
      if (this.state.session) {
        this.setState({activity: '正在切换账号'});
        await beginAccountSwitch();
      }
      if (this.active) this.setState({dialog: 'web'});
    } catch (error) {
      if (this.active) toast(errorMessage(error));
    } finally {
      if (this.active) this.setState({activity: undefined});
    }
  };

  render() {
    const {session, sessionError, dialog, activity} = this.state;
    return (
      <AccountPage
        title={locales.QQ_MUSIC}
        session={session}
        sessionError={sessionError}
        activity={activity}
        loginLabel={locales.WEB_LOGIN}
        goBack={this.props.navigation.goBack}
        login={this.login}
        retrySession={this.loadSession}
        logout={this.logout}
      >
        {dialog && (
          <Modal animationType="fade" visible onRequestClose={this.closeDialog}>
            <PageContainer
              title={locales.WEB_LOGIN}
              goBack={this.closeDialog}
              backIcon={{name: icons.WINDOW_CLOSE}}
            >
              <QQLoginWebView onMessage={this.onQQMusicMessage} />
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
      if (new URL(event.nativeEvent.url).origin !== 'https://y.qq.com') return;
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
});

const injectedJavaScript = `
  (function () {
    var opened = false;
    var appliedScale = 0;
    function message() {
      if (location.origin !== 'https://y.qq.com') return;
      if (location.pathname === '/n/ryqq_v2/profile') {
        var login = document.querySelector('.profile_unlogin__btn');
        if (!opened && login) {
          opened = true;
          login.click();
        }
        var dialog = document.querySelector('.login-box');
        var width = dialog && Math.max(screen.width, dialog.offsetWidth + 24);
        if (width && appliedScale !== screen.width / width) {
          appliedScale = screen.width / width;
          var viewport = document.querySelector('meta[name="viewport"]');
          if (!viewport) {
            viewport = document.createElement('meta');
            viewport.name = 'viewport';
            document.head.appendChild(viewport);
          }
          viewport.content = 'width=' + width + ', initial-scale=' + appliedScale;
        }
        var wrap = dialog && dialog.closest('.yqq-dialog-wrap');
        if (wrap && width) {
          wrap.style.minWidth = '0';
          wrap.style.width = width + 'px';
          wrap.style.minHeight = '0';
          wrap.style.height = window.visualViewport ? window.visualViewport.height + 'px' : '100dvh';
        }
      }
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
