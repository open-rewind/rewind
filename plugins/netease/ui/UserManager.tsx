import {toast} from '../../shared/rewind-ui/native/toast';
import * as immer from 'immer';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from '../../shared/rewind-ui/components/Scrolling';
import * as components from '../../shared/rewind-ui/components/index';
import SearchUser from './SearchUser';
import providers from '../../shared/catalog-ui/services/providers';
import names from '../../shared/rewind-ui/events/names';
import icons from '../../shared/rewind-ui/theme/icons';
import locales from '../../shared/rewind-ui/locales/index';
import * as events from '../../shared/rewind-ui/events/index';
import * as utils from '../../shared/rewind-ui/utils/index';
import * as types from '../../shared/rewind-ui/utils/types';
import usersModule from '../../shared/catalog-ui/storage/users';
import type {ScreenProps} from '../../shared/rewind-ui/navigation/types';
import type {NeteaseAccount} from '../../shared/rewind-ui/storage/models';
import type {TrackId} from '../../shared/catalog-ui/services/track';
import type {Subscription} from '../../shared/rewind-ui/events/Emitter';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
interface State {
  users: NeteaseAccount[];
  showSearchUser: boolean;
  activeUserId?: TrackId | null;
  deleting: boolean;
}
class UserManager extends React.PureComponent<ScreenProps<'UserManager'>, State> {
  onSelectedUser!: Subscription;
  backSubscription?: ReactNative.NativeEventSubscription;
  state: State = {
    users: [],
    showSearchUser: false,
    activeUserId: null,
    deleting: false,
  };
  onBackPress = () => {
    const deleting = this.state.deleting;
    return (
      !!deleting &&
      (this.setState({
        deleting: !deleting,
      }),
      true)
    );
  };
  saveUsers = () => {
    const users = this.state.users;
    if (types.isArray(users) && users.length > 0) {
      return usersModule
        .saveRestUsers(users.slice(1))
        .catch((error) => toast('保存账号失败：' + errorMessage(error)));
    }
  };
  getInfo = async () => {
    const accounts = await usersModule.getUserInfo();
    const rest = await usersModule.getRestUsers();
    const active = accounts?.netEase;
    this.setState({
      users: [...(active?.avatarUrl ? [active] : []), ...(Array.isArray(rest) ? rest : [])],
      activeUserId: active?.userId,
    });
  };
  onClosed = () => {
    this.props.navigation.goBack();
  };
  onSearchUser = () => {
    this.setState({
      showSearchUser: true,
    });
  };
  onDelete = () => {
    this.setState({
      deleting: !this.state.deleting,
    });
  };
  onPress = (e: NeteaseAccount, t: number) => {
    const state = this.state;
    const {deleting, users} = state;
    if (deleting === true) {
      if (t === 0) {
        return void toast(locales.CAN_NOT_REMOVE_CURRENT_USER);
      }
      const l = immer.produce(users, function (e) {
        e.splice(t, 1);
      });
      this.setState({
        users: l,
      });
    } else {
      if (e.userId != null) this.onUserInfo(e.userId);
    }
  };
  onUserInfo = (userId: TrackId) => {
    this.props.navigation.navigate('UserInfo', {
      userId,
    });
  };
  onSelected = (e: NeteaseAccount) => {
    const users = this.state.users;
    const r = users.some((user) => user.userId === e.userId);
    if (r !== true) {
      if (types.isObject(e)) {
        toast(locales.ADDED_TO_TOGGLE_LIST);
        const s = immer.produce(users, function (t) {
          return t.filter((t) => t.userId !== e.userId);
        });
        this.setState({
          users: [...s, e],
        });
      }
    } else {
      toast(locales.ALREADY_IN_TOGGLE_LIST);
    }
  };
  onChangeUser = async (e: NeteaseAccount, t: number) => {
    const r = immer.produce(this.state.users, function (e) {
      utils.swap(e, t, 0);
    });
    try {
      await usersModule.saveUserStorage(e, providers.netEase);
      this.setState({
        users: r,
      });
      events.emitter.emit(names.UserLogined);
      toast(`已切换到 ${e.nickname}`);
    } catch (error) {
      toast('切换账号失败：' + errorMessage(error));
    }
  };
  renderItem = ({item, index}: {item: NeteaseAccount; index: number}) => {
    return (
      <components.ListItem
        key={index}
        title={item.nickname}
        subtitle={item.signature}
        img={`${item.avatarUrl}?param=200y200`}
        onPress={() => {
          return this.onPress(item, index);
        }}
        onLongPress={() => {
          return this.onChangeUser(item, index);
        }}
      />
    );
  };
  componentDidMount() {
    this.getInfo();
    this.onSelectedUser = events.emitter.addListener(names.SelectedUser, (t) => {
      this.onSelected(t);
    });
    this.backSubscription = ReactNative.BackHandler.addEventListener(
      'hardwareBackPress',
      this.onBackPress,
    );
  }
  componentWillUnmount() {
    this.saveUsers();
    this.onSelectedUser.remove();
    this.backSubscription?.remove();
  }
  render() {
    const state = this.state;
    const {users, showSearchUser, deleting} = state;
    return (
      <components.PageContainer
        title={deleting === true ? locales.REMOVE : locales.TOGGLE}
        goBack={this.onClosed}
        backIcon={{
          name: icons.WINDOW_CLOSE,
        }}
        rightIcon={[
          {
            name: icons.ACCOUNT_PLUS,
            onPress: this.onSearchUser,
          },
          {
            name: deleting === true ? icons.DELETE_OUTLINE : icons.DELETE,
            onPress: this.onDelete,
          },
        ]}
        blur={true}
      >
        <reactNativeSpringScrollview.SpringScrollView>
          {users.map((item, index) =>
            this.renderItem({
              item,
              index,
            }),
          )}
        </reactNativeSpringScrollview.SpringScrollView>
        <SearchUser
          isOpen={showSearchUser}
          onModalClose={() => {
            return this.setState({
              showSearchUser: false,
            });
          }}
          onSelected={this.onSelected}
        />
      </components.PageContainer>
    );
  }
}
export default UserManager;
