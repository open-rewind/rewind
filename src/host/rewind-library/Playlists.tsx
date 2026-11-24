import Text from '../shared/rewind-ui/components/Text';
import Pager from '../shared/rewind-ui/components/Pager';
import * as immer from 'immer';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeLargelist from '../shared/rewind-ui/components/Scrolling';
import * as components from '../shared/rewind-ui/components/index';
import PlaylistTabs from '../shared/catalog-ui/playlists/PlaylistTabs';
import * as constants from '../shared/rewind-ui/theme/constants';
import icons from '../shared/rewind-ui/theme/icons';
import locales from '../shared/rewind-ui/locales/index';
import playlistFiles from '../shared/rewind-ui/storage/playlistFiles';
import CreatePlaylist from '../playlists/rewind/CreatePlaylist';
import {toast} from '../shared/rewind-ui/native/toast';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import type {Navigation} from '../shared/rewind-ui/navigation/types';
import type {CustomPlaylist} from '../shared/rewind-ui/storage/models';
import type {CatalogAccount} from '../shared/catalog-ui/accounts';
import {getContext} from '../shared/rewind-ui/runtime';
interface Props {
  apisOrder: string[];
  accounts: readonly CatalogAccount[];
  navigation: Navigation;
  onRefresh(account: CatalogAccount): Promise<void>;
}
class Playlists extends React.PureComponent<
  Props,
  {custom: CustomPlaylist[]; showModal: boolean; page: number}
> {
  pager = React.createRef<React.ElementRef<typeof Pager>>();
  active = false;
  _customScrollView: reactNativeLargelist.LargeList<CustomPlaylist> | null = null;
  _nativeOffset = {
    x: new ReactNative.Animated.Value(0),
    y: new ReactNative.Animated.Value(0),
  };
  state: {custom: CustomPlaylist[]; showModal: boolean; page: number} = {
    custom: [],
    showModal: false,
    page: this.props.apisOrder.length > 1 ? 1 : 0,
  };
  renderPagerContent = () => {
    return this.props.apisOrder.map((e) => this.renderContent(e));
  };
  account(key: string) {
    return this.props.accounts.find((item) => item.key === key);
  }
  renderContent = (e: string) => {
    if (e === 'custom') {
      return this.renderCustomContainer();
    }
    const account = this.account(e);
    const home = account?.home;
    if (!account || !home) return null;
    const {playlists: items = [], profile} = account.snapshot();
    let list: reactNativeLargelist.LargeList<(typeof items)[number]> | null = null;
    return (
      <ReactNative.View key={e}>
        {items?.length > 0 ? (
          <reactNativeLargelist.LargeList
            ref={(value) => {
              list = value;
            }}
            onRefresh={async () => {
              try {
                await this.props.onRefresh(account);
              } finally {
                list?.endRefresh();
              }
            }}
            refreshHeader={PlaylistTabs}
            renderHeader={() => {
              return this.renderHeader(e);
            }}
            data={[
              {
                items,
              },
            ]}
            heightForIndexPath={function () {
              return constants.ITEM_HEIGHT;
            }}
            renderIndexPath={({row}) => (
              <components.ListItem
                {...home.displayPlaylist(items[row])}
                onPress={() => home.openPlaylist(items[row], row, profile)}
              />
            )}
            onNativeContentOffsetExtract={this._nativeOffset}
          />
        ) : (
          this.emptyTip(e)
        )}
      </ReactNative.View>
    );
  };
  renderCustomContainer = () => {
    const custom = this.state.custom;
    return (
      <ReactNative.View key={'custom'}>
        {custom?.length > 0 ? (
          <reactNativeLargelist.LargeList
            ref={(e) => {
              this._customScrollView = e;
            }}
            onRefresh={this.refreshLocal}
            refreshHeader={PlaylistTabs}
            renderHeader={() => {
              return this.renderHeader('custom');
            }}
            data={[
              {
                items: custom,
              },
            ]}
            heightForIndexPath={function () {
              return constants.ITEM_HEIGHT;
            }}
            renderIndexPath={({row}) => {
              return this._renderLocal({
                item: custom[row],
                index: row,
              });
            }}
            onNativeContentOffsetExtract={this._nativeOffset}
          />
        ) : (
          this.emptyTip('custom')
        )}
      </ReactNative.View>
    );
  };
  onHeader = (key: string) => {
    if (key === 'custom') this.createLocal();
    else this.onEmptyTip(key);
  };
  createLocal = () => {
    this.setState({
      showModal: !this.state.showModal,
    });
  };
  createPL = async ({title, img}: {title: string; img: string}) => {
    try {
      const current = await playlistFiles.getPlaylist();
      const playlists = [
        ...current.playlists,
        {
          title,
          img,
          tracks: [],
        },
      ];
      await playlistFiles.toPlaylist({
        ...current,
        playlists,
      });
      this.setState({
        custom: playlists,
        showModal: false,
      });
    } catch (error) {
      toast('创建歌单失败：' + errorMessage(error));
    }
  };
  refreshLocal = () => {
    return this.loadLocalPlaylist();
  };
  loadLocalPlaylist = async () => {
    try {
      const {playlists} = await playlistFiles.getPlaylist();
      if (!this.active) return;
      this.setState({
        custom: playlists,
      });
    } catch (error) {
      if (this.active) toast('读取歌单失败：' + errorMessage(error));
    } finally {
      this._customScrollView?.endRefresh();
    }
  };
  alertDeleteLocalPL = (_item: CustomPlaylist, t: number) => {
    ReactNative.Alert.alert(locales.CONFIRM_DELETE_CUSTOM_MIX, locales.CAN_NOT_RECOVER, [
      {
        text: locales.CANCEL,
        onPress: function () {
          return null;
        },
        style: 'cancel',
      },
      {
        text: locales.CONFIRM,
        onPress: () => {
          return this.deleteLocalPL(t);
        },
      },
    ]);
  };
  deleteLocalPL = async (e: number) => {
    try {
      const current = await playlistFiles.getPlaylist();
      const t = immer.produce(current.playlists, function (t) {
        t.splice(e, 1);
      });
      await playlistFiles.toPlaylist({
        ...current,
        playlists: t,
      });
      this.setState({
        custom: t,
      });
    } catch (error) {
      toast('删除歌单失败：' + errorMessage(error));
    }
  };
  emptyTip = (e: string) => {
    return (
      <reactNativeLargelist.SpringScrollView
        contentStyle={{
          flex: 1,
        }}
      >
        {this.renderHeader(e)}
        <ReactNative.View
          style={{
            height: '100%',
            alignItems: 'center',
            justifyContent: 'center',
            flex: 1,
          }}
        >
          <ReactNative.TouchableNativeFeedback
            onPress={() => {
              return this.onEmptyTip(e);
            }}
          >
            <ReactNative.View style={P.btnCon}>
              <Text style={P.labelText}>
                {e === 'custom' ? '无本地歌单，点击创建。' : this.account(e)?.home?.emptyLabel}
              </Text>
            </ReactNative.View>
          </ReactNative.TouchableNativeFeedback>
        </ReactNative.View>
      </reactNativeLargelist.SpringScrollView>
    );
  };
  onEmptyTip = (key: string) => {
    if (key === 'custom') return this.createLocal();
    const account = this.account(key);
    if (account) getContext().ui.navigate(account.page);
  };
  renderHeader = (e: string) => {
    const home = this.account(e)?.home;
    return (
      <ReactNative.Animated.View
        style={[
          P.headerCon,
          {
            alignItems: 'center',
            justifyContent: 'center',
          },
          {
            opacity: this._nativeOffset.y.interpolate({
              inputRange: [-80, 0],
              outputRange: [0, 1],
              extrapolate: 'clamp',
            }),
          },
        ]}
      >
        {home ? (
          <ReactNative.Pressable
            accessibilityRole="button"
            accessibilityLabel={`${home.label} · ${locales.MANAGE_ACCOUNTS}`}
            onPress={() => this.onHeader(e)}
            style={P.accountLink}
          >
            <ReactNative.Image source={{uri: home.image}} style={P.accountIcon} />
            <Text style={P.labelText}>{locales.MANAGE_ACCOUNTS}</Text>
            <components.Icon name={icons.CHEVRON_RIGHT} size={16} />
          </ReactNative.Pressable>
        ) : (
          <components.Icon
            name={icons.DISC}
            onPress={() => {
              return this.onHeader(e);
            }}
          />
        )}
      </ReactNative.Animated.View>
    );
  };
  _renderLocal = ({item, index}: {item: CustomPlaylist; index: number}) => {
    return (
      <components.ListItem
        errorIconName={icons.DISC}
        img={item.img}
        key={index}
        title={item.title}
        subtitle={String(item.tracks.length)}
        onPress={() => {
          return this.props.navigation.navigate('CustomPlaylist', {playlist: item, index});
        }}
        onLongPress={() => {
          return this.alertDeleteLocalPL(item, index);
        }}
      />
    );
  };
  componentDidMount() {
    this.active = true;
    if (this.props.apisOrder.includes('custom')) this.loadLocalPlaylist();
  }
  componentWillUnmount() {
    this.active = false;
  }
  componentDidUpdate(previous: Props) {
    if (!previous.apisOrder.includes('custom') && this.props.apisOrder.includes('custom'))
      void this.loadLocalPlaylist();
    if (previous.apisOrder.join(',') !== this.props.apisOrder.join(',')) {
      const selected = previous.apisOrder[this.state.page];
      const page =
        previous.apisOrder.length < 2 && this.props.apisOrder.length > 1
          ? 1
          : Math.max(0, this.props.apisOrder.indexOf(selected));
      this.setState({page});
      this.pager.current?.setPage(page);
    }
  }
  render() {
    return (
      <ReactNative.View
        style={{
          flex: 1,
        }}
      >
        <ReactNative.View style={{flexDirection: 'row', paddingHorizontal: 16, gap: 8}}>
          {this.props.apisOrder.map((api, index) => (
            <ReactNative.TouchableOpacity
              key={api}
              accessibilityRole="tab"
              accessibilityState={{selected: this.state.page === index}}
              onPress={() => this.pager.current?.setPage(index)}
              style={{
                flex: 1,
                minHeight: 48,
                alignItems: 'center',
                justifyContent: 'center',
                borderBottomWidth: 1,
                borderBottomColor: this.state.page === index ? '#bdbdbd' : 'transparent',
              }}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: this.state.page === index ? '600' : '400',
                  opacity: this.state.page === index ? 1 : 0.55,
                }}
              >
                {api === 'custom' ? '本地歌单' : this.account(api)?.home?.label}
              </Text>
            </ReactNative.TouchableOpacity>
          ))}
        </ReactNative.View>
        {React.createElement(
          Pager,
          {
            style: {
              flex: 1,
            },
            key: this.props.apisOrder.join(','),
            initialPage: Math.min(this.state.page, this.props.apisOrder.length - 1),
            ref: this.pager,
            onPageSelected: ({nativeEvent}) => {
              this.setState({page: nativeEvent.position});
            },
          },
          this.renderPagerContent(),
        )}
        <CreatePlaylist
          showModal={this.state.showModal}
          closeModal={() => {
            return this.setState({
              showModal: false,
            });
          }}
          createPL={this.createPL}
        />
      </ReactNative.View>
    );
  }
}
export default Playlists;
const P = ReactNative.StyleSheet.create({
  headerCon: {
    minHeight: 48,
    alignItems: 'center',
    flexDirection: 'row',
  },
  accountLink: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  accountIcon: {width: 20, height: 20},
  labelText: {
    fontSize: 13,
    opacity: 0.9,
  },
  btnCon: {
    height: 50,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
