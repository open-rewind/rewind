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
import SearchUser from './SearchUser';

const api = 'netEase';

interface State {
  session?: NeteaseAccount | null;
  sessionError?: string;
  dialog?: 'qr' | 'search';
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
    this.stops = [
      getContext().sources.subscribe(closeIfDisabled),
      emitter.addListener(names.SelectedUser, this.rememberUser).remove,
    ];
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
        emitter.emit(names.UserLogined);
      } else if (!session && previous) {
        await users.clearLoginProfile(previous, api);
        emitter.emit(names.UserLogined);
      }
      if (this.active) this.setState({session});
    } catch (error) {
      if (this.active) this.setState({sessionError: errorMessage(error)});
    }
  };

  rememberUser = async (profile: UserProfile) => {
    try {
      await users.rememberPlaylistUser(profile, api);
      if (this.active) this.forceUpdate();
    } catch (error) {
      if (this.active) toast(errorMessage(error));
    }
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

  onLoggedIn = async (profile: UserProfile) => {
    await users.saveLoginProfile(profile, api, true);
    if (this.active) this.setState({session: profile, dialog: undefined});
    emitter.emit(names.UserLogined);
  };

  selectUser = (profile: NeteaseAccount) =>
    this.run(locales.FETCHING_PLAYLIST, async () => {
      if (profile.userId == null) throw new Error(locales.PLAYLIST_FETCH_FAILED);
      const response = await Netease.user_playlist(profile.userId);
      if (!this.active) return;
      if (response.code !== 200 || !response.playlist)
        throw new Error(response.message || locales.PLAYLIST_FETCH_FAILED);
      await users.selectPlaylistUser(profile, api, response.playlist);
    });

  removeUser = (profile: NeteaseAccount) =>
    this.run(locales.REMOVE, () => users.removePlaylistUser(profile, api));

  logout = (switchAccount = false) =>
    this.run(
      locales.SIGNING_OUT,
      async () => {
        const session = this.state.session;
        if (!session) return;
        const response = await Netease.login_out();
        if (response.code !== 200) throw new Error(response.message || locales.ERROR);
        await users.clearLoginProfile(session, api);
        if (this.active) this.setState({session: null, dialog: switchAccount ? 'qr' : undefined});
      },
      true,
    );

  closeDialog = () => this.setState({dialog: undefined});

  render() {
    const {session, sessionError, dialog, activity} = this.state;
    return (
      <AccountPage
        title={locales.NETEASE_MUSIC}
        account={users.snapshot(api)}
        session={session}
        sessionError={sessionError}
        activity={activity}
        loginLabel={locales.QR_LOGIN}
        goBack={this.props.navigation.goBack}
        login={() => this.setState({dialog: 'qr'})}
        retrySession={this.loadSession}
        logout={this.logout}
        findUsers={() => this.setState({dialog: 'search'})}
        select={this.selectUser}
        refresh={this.selectUser}
        remove={this.removeUser}
        openProfile={({userId}) => {
          if (userId != null) this.props.navigation.navigate('UserInfo', {userId});
        }}
      >
        {dialog === 'qr' && (
          <NeteaseQrLogin onClose={this.closeDialog} onLoggedIn={this.onLoggedIn} />
        )}
        {dialog === 'search' && (
          <SearchUser isOpen onModalClose={this.closeDialog} onSelected={this.selectUser} />
        )}
      </AccountPage>
    );
  }
}
