import React from 'react';
import AccountPage from '../../../src/host/shared/catalog-ui/AccountPage';
import {samePlaylistUser} from '../../../src/host/shared/catalog-ui/accounts';
import {Netease} from '../../../src/host/shared/catalog-ui/services';
import users from '../../../src/host/shared/catalog-ui/storage/users';
import {emitter} from '../../../src/host/shared/rewind-ui/events';
import names from '../../../src/host/shared/rewind-ui/events/names';
import {isPlatformEnabled} from '../../../src/host/shared/rewind-ui/features/account/platforms';
import locales from '../../../src/host/shared/rewind-ui/locales';
import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import type {ScreenProps, UserProfile} from '../../../src/host/shared/rewind-ui/navigation/types';
import {getContext} from '../../../src/host/shared/rewind-ui/runtime';
import type {NeteaseAccount} from '../../../src/host/shared/rewind-ui/storage/models';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
import NeteaseQrLogin from './NeteaseQrLogin';

const api = 'netEase';

interface State {
  session?: NeteaseAccount | null;
  sessionError?: string;
  dialog?: 'qr';
  activity?: string;
}

export default class NeteaseLogin extends React.PureComponent<
  Pick<ScreenProps<'NeteaseLogin'>, 'navigation'>,
  State
> {
  active = false;
  stops: (() => unknown)[] = [];
  state: State = {};

  componentDidMount() {
    this.active = true;
    const closeIfDisabled = () => {
      if (!isPlatformEnabled(api)) this.props.navigation.goBack();
    };
    this.stops = [getContext().sources.subscribe(closeIfDisabled)];
    if (isPlatformEnabled(api)) void this.loadSession();
    else closeIfDisabled();
  }

  componentWillUnmount() {
    this.active = false;
    for (const stop of this.stops) stop();
  }

  loadSession = async () => {
    this.setState({session: undefined, sessionError: undefined});
    try {
      const response = await Netease.login_status();
      if (!this.active) return;
      if (response.code !== 200 && response.code !== 301)
        throw new Error(response.message || `${locales.ERROR} (${response.code})`);
      const session = response.code === 200 ? (response.profile ?? null) : null;
      const previous = users.snapshot(api).loginProfile;
      if (session && !samePlaylistUser(previous, session)) {
        await users.saveLoginProfile(session, api);
        emitter.emit(names.UserLogined, api);
      } else if (!session && previous) {
        await users.clearLoginProfile(api);
        emitter.emit(names.UserLogined, api);
      }
      if (this.active) this.setState({session});
    } catch (error) {
      if (this.active) this.setState({sessionError: errorMessage(error)});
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

  onLoggedIn = async (profile: UserProfile) => {
    await users.saveLoginProfile(profile, api);
    if (this.active) this.setState({session: profile, dialog: undefined});
    emitter.emit(names.UserLogined, api);
  };

  logout = () =>
    this.run(locales.SIGNING_OUT, async () => {
      const session = this.state.session;
      if (!session) return;
      const response = await Netease.login_out();
      if (response.code !== 200) throw new Error(response.message || locales.ERROR);
      await users.clearLoginProfile(api);
      if (this.active) this.setState({session: null, dialog: undefined});
    });

  closeDialog = () => this.setState({dialog: undefined});

  render() {
    const {session, sessionError, dialog, activity} = this.state;
    return (
      <AccountPage
        title={locales.NETEASE_MUSIC}
        session={session}
        sessionError={sessionError}
        activity={activity}
        loginLabel={locales.QR_LOGIN}
        goBack={this.props.navigation.goBack}
        login={() => this.setState({dialog: 'qr'})}
        retrySession={this.loadSession}
        logout={this.logout}
      >
        {dialog === 'qr' && (
          <NeteaseQrLogin onClose={this.closeDialog} onLoggedIn={this.onLoggedIn} />
        )}
      </AccountPage>
    );
  }
}
