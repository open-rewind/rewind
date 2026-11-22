import {togglePersonalRadio} from '../rewind/src/player/commands';
import log from '../rewind/src/services/logger';
import locales from '../rewind/src/locales';
import {toast} from '../rewind/src/native/toast';
import Pager from '../rewind/src/components/Pager';
import * as appStorage from '../rewind/src/storage/index';
import * as React from 'react';
import * as ReactNative from 'react-native';
import FadingEdge from '../rewind/src/components/FadingEdge';
import * as Index from '../rewind/src/components/index';
import providers from '../rewind/src/services/providers';
import * as defaults from '../rewind/src/settings/defaults';
import * as constants from '../rewind/src/theme/constants';
import names from '../rewind/src/events/names';
import pagesModule from '../rewind/src/settings/pages';
import keysModule from '../rewind/src/storage/keys';
import * as services from '../rewind/src/services/index';
import * as events from '../rewind/src/events/index';
import * as utils from '../rewind/src/utils/index';
import playlists from '../rewind/src/storage/playlists';
import users from '../rewind/src/storage/users';
import Playlists from './Playlists';
import PlaylistHeader from './PlaylistHeader';
import _netinfo from '@react-native-community/netinfo';
import type {Navigation} from '../rewind/src/navigation/types';
import type {Provider, OnlineProvider} from '../rewind/src/services/providers';
import type {TrackId} from '../rewind/src/services/track';
import type {Accounts, Playlist} from '../rewind/src/storage/models';
import type {Subscription} from '../rewind/src/events/Emitter';
import type {OpenPlaylist} from './Playlists';
import type {LargeList} from '../rewind/src/components/Scrolling';
import {errorMessage} from '../rewind/src/utils/types';
import {isPlatformEnabled} from '../rewind/src/features/account/platforms';
import {getContext} from '../rewind/src/runtime';
interface State {
  quickPage: number;
  netEase: Playlist[];
  qqMusic: Playlist[];
  showList: boolean;
  isConnected: boolean | null;
  userId: TrackId;
  autoSetPlaylistOrder: boolean;
  pagesOrder: typeof pagesModule.pages;
  apisOrder: typeof pagesModule.apis;
}
class Home extends React.PureComponent<{navigation: Navigation}, State> {
  active = false;
  loginTimer?: ReturnType<typeof setTimeout>;
  loginedListener?: Subscription;
  playlistSetOrderListener?: Subscription;
  setStateListener?: Subscription;
  unsubscribeSources?: () => void;
  state: State = {
    quickPage: 0,
    netEase: [],
    qqMusic: [],
    showList: true,
    isConnected: true,
    userId: 0,
    autoSetPlaylistOrder: defaults.defaultSettings.autoSetPlaylistOrder.on,
    pagesOrder: pagesModule.pages,
    apisOrder: pagesModule.apis,
  };
  dailySignin = async () => {
    if (!isPlatformEnabled('netEase')) return;
    try {
      return await services.Netease.daily_signin();
    } catch (error) {
      log('签到失败', errorMessage(error));
    }
  };
  happyBirthday = async () => {
    if (!isPlatformEnabled('netEase')) return;
    const id = (await users.getUserInfo())?.netEase?.userId;
    if (!id) {
      return;
    }
    const response = await services.Netease.profile(id);
    if (
      this.active &&
      response?.code === 200 &&
      response.profile?.birthday != null &&
      utils.timeFormatter.isToday(response.profile.birthday)
    ) {
      this.props.navigation.navigate('HappyBirthday', {
        profile: {...response.profile, birthday: response.profile.birthday},
      });
    }
  };
  loadOrder = () => {
    appStorage.storage
      .load<State['pagesOrder']>({
        key: keysModule.pagesOrder,
      })
      .then((pagesOrder) => {
        if (this.active && pagesOrder) {
          this.setState({
            pagesOrder,
          });
        }
      })
      .catch(this.onOrderError);
    appStorage.storage
      .load<State['apisOrder']>({
        key: keysModule.apisOrder,
      })
      .then((apisOrder) => {
        if (this.active && apisOrder) {
          this.setState({
            apisOrder,
          });
        }
      })
      .catch(this.onOrderError);
  };
  onOrderError = (error: unknown) => {
    if (this.active && !(error instanceof Error && error.name === 'NotFoundError'))
      toast('读取排序失败：' + errorMessage(error));
  };
  loadStorage = async () => {
    try {
      const stored = await users.getUserPlayList();
      if (!this.active) return;
      if (stored) {
        if (stored.netEase) {
          this.setState({
            netEase: stored.netEase,
          });
        }
        if (stored.qqMusic) {
          this.setState({
            qqMusic: stored.qqMusic,
          });
        }
      } else {
        await this.loadPlaylistById();
      }
    } catch (error) {
      if (this.active) toast('读取歌单失败：' + errorMessage(error));
    }
  };
  loadPlaylistById = async (api?: OnlineProvider, list?: LargeList<Playlist>) => {
    try {
      if (this.state.isConnected !== true) {
        return;
      }
      const accounts = await users.getUserInfo();
      if (!accounts) {
        return;
      }
      if (api) {
        if (isPlatformEnabled(api))
          await (api === 'netEase' ? this.loadPlaylist_netEase : this.loadPlaylist_qqMusic)(
            accounts,
          );
      } else {
        await this.loadPlaylist_netEase(accounts);
        await this.loadPlaylist_qqMusic(accounts);
      }
    } catch (error) {
      if (this.active) toast(`歌单加载失败：${errorMessage(error)}`);
    } finally {
      list?.endRefresh?.();
    }
  };
  loadPlaylist_netEase = async (accounts: Accounts) => {
    if (!isPlatformEnabled('netEase')) return;
    const userId = accounts?.netEase?.userId;
    if (!userId) {
      return;
    }
    this.setState({
      userId,
    });
    await this.getNeteasePlaylist(userId);
    await this.netEaselikelist(userId);
  };
  loadPlaylist_qqMusic = async (accounts: Accounts) => {
    if (!isPlatformEnabled('qqMusic')) return;
    const id = accounts?.qqMusic?.userId;
    if (!id) {
      return;
    }
    await this.getQQMusicPlaylist(id);
    await this.qqMusicLikelist();
  };
  setDefaultState = () => {
    this.setState({
      netEase: [],
      qqMusic: [],
      showList: true,
      isConnected: true,
      userId: 0,
    });
  };
  netEaseRefreshLogin = async () => {
    if (isPlatformEnabled('netEase') && this.state.isConnected === true) {
      try {
        return await services.Netease.login_refresh();
      } catch (error) {
        log('刷新登录失败', errorMessage(error));
      }
    }
  };
  netEaselikelist = async (id: TrackId) => {
    if (!id || !isPlatformEnabled('netEase')) {
      return;
    }
    const response = await services.Netease.likelist(id);
    if (this.active && isPlatformEnabled('netEase') && response?.code === 200 && response.ids) {
      await users.saveUserLikeList(response.ids, providers.netEase);
    }
  };
  qqMusicLikelist = async () => {
    if (!isPlatformEnabled('qqMusic')) return;
    const saved = await users.getUserPlayList();
    const id = saved?.qqMusic?.[0]?.id;
    if (!id) return;
    const playlists = await services.QQMusic.disslist({
      id,
    });
    if (this.active && isPlatformEnabled('qqMusic') && playlists?.[0]?.songlist)
      await users.saveUserLikeList(
        playlists[0].songlist.map((song) => {
          const id = song.songmid || song.mid;
          if (!id) throw new Error('QQ 喜欢列表缺少歌曲标识');
          return id;
        }),
        providers.qqMusic,
      );
  };
  getQQMusicPlaylist = async (id: TrackId) => {
    if (!id) {
      return;
    }
    const profile = await services.QQMusic.profile(id);
    if (!profile?.mymusic) {
      throw new Error(locales.PLAYLIST_FETCH_FAILED);
    }
    const created = await services.QQMusic.user_created_list(id);
    const liked = profile.mymusic.find((item) => item.title === '喜欢' || item.title === '我喜欢');
    if (!profile.mydiss?.list || !created) throw new Error(locales.PLAYLIST_FETCH_FAILED);
    const items = [...(liked ? [liked] : []), ...profile.mydiss.list, ...created];
    const ordered = await playlists.newOrder({
      api: providers.qqMusic,
      newArr: items,
      on: this.state.autoSetPlaylistOrder,
    });
    if (!this.active || !isPlatformEnabled('qqMusic')) return;
    await users.saveUserPlayList(ordered, providers.qqMusic);
    if (this.active) this.setState({qqMusic: ordered});
  };
  getNeteasePlaylist = async (id: TrackId) => {
    if (!id) {
      return;
    }
    const response = await services.Netease.user_playlist(id);
    if (!Array.isArray(response?.playlist)) {
      throw new Error(response?.message || locales.PLAYLIST_FETCH_FAILED);
    }
    const ordered = await playlists.newOrder({
      api: providers.netEase,
      newArr: response.playlist,
      on: this.state.autoSetPlaylistOrder,
    });
    if (!this.active || !isPlatformEnabled('netEase')) return;
    await users.saveUserPlayList(ordered, providers.netEase);
    if (this.active) this.setState({netEase: ordered});
  };
  Playlist: OpenPlaylist = (...args) => {
    const [playlist, t, index] = args;
    const userId = this.state.userId;
    switch (t) {
      case providers.netEase:
        this.props.navigation.navigate('Playlist', {
          playlist,
          userId,
          api: providers.netEase,
          index,
          subscribed: true,
        });
        break;
      case providers.qqMusic:
        this.props.navigation.navigate('Playlist', {
          playlist,
          api: providers.qqMusic,
          index,
          subscribed: true,
        });
        break;
      case providers.local:
        this.props.navigation.navigate('CustomPlaylist', {
          playlist,
          index,
        });
    }
  };
  collectPlaylistOrder = async ({api, index}: {api: Provider; index: number}) => {
    try {
      const result = await playlists.collect({
        playlist: {
          netEase: this.state.netEase,
          qqMusic: this.state.qqMusic,
        },
        api,
        index,
      });
      if (result) {
        this.setState({
          ...this.state,
          [api]: result,
        });
      }
    } catch (error) {
      toast(`保存歌单顺序失败：${errorMessage(error)}`);
    }
  };
  renderPager = () => {
    const ctx = getContext();
    const pagesOrder = this.state.pagesOrder.filter(({page}) => {
      if (page === 'localMusic') return ctx.ui.pages().some(({id}) => id === 'LocalMusic');
      if (page === 'history') return ctx.ui.pages().some(({id}) => id === 'MusicHistory');
      if (page === 'favs') return isPlatformEnabled('netEase') || isPlatformEnabled('qqMusic');
      if (page === 'privateFM') return isPlatformEnabled('netEase') && !!ctx.get('playback');
      return isPlatformEnabled('netEase');
    });
    return utils.groupedArray(pagesOrder, 4).map((e, t) => (
      <ReactNative.View style={M.compCon} key={t}>
        {e.map((e, t) => (
          <PlaylistHeader
            icon={e.icon}
            title={e.title}
            key={t}
            onPress={() => {
              return this.goToPage(e.page);
            }}
          />
        ))}
      </ReactNative.View>
    ));
  };
  renderHeader = () => {
    const pages = this.renderPager();
    return (
      <ReactNative.View style={{marginBottom: 8}}>
        <Pager
          initialPage={0}
          style={{height: 68, width: '100%'}}
          onPageSelected={(event) => this.setState({quickPage: event.nativeEvent.position})}
        >
          {pages}
        </Pager>
        {pages.length > 1 && (
          <ReactNative.View
            accessible
            accessibilityLabel={`快捷功能，第 ${this.state.quickPage + 1} 页，共 ${pages.length} 页`}
            style={{
              height: 12,
              flexDirection: 'row',
              gap: 5,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            {pages.map((_, index) => (
              <ReactNative.View
                key={index}
                style={{
                  height: 3,
                  width: this.state.quickPage === index ? 12 : 3,
                  borderRadius: 2,
                  backgroundColor: this.state.quickPage === index ? '#bdbdbd' : '#454545',
                }}
              />
            ))}
          </ReactNative.View>
        )}
      </ReactNative.View>
    );
  };
  goToPage = (e: string) => {
    switch (e) {
      case 'localMusic':
        getContext().ui.navigate('LocalMusic');
        break;
      case 'history':
        this.props.navigation.navigate('MusicHistory');
        break;
      case 'recommend':
        this.props.navigation.navigate('MusicRecommend');
        break;
      case 'radio':
        this.props.navigation.navigate('Radio');
        break;
      case 'privateFM':
        togglePersonalRadio();
        break;
      case 'charts':
        this.props.navigation.navigate('Charts');
        break;
      case 'favs':
        this.props.navigation.navigate('Favs');
        break;
      case 'hotPlaylist':
        this.props.navigation.navigate('HotPlaylist');
        break;
      case 'subNewSongs':
        this.props.navigation.navigate('SubNewSongs');
    }
  };
  componentDidMount() {
    this.active = true;
    const stopUI = getContext().ui.subscribe(() => this.forceUpdate());
    const stopServices = getContext().on('internal/service', (name) => {
      if (name === 'history' || name === 'playback' || name === 'playlists') this.forceUpdate();
    });
    const dispose = getContext().sources.subscribe(() => {
      this.setState((state) => ({
        netEase: isPlatformEnabled('netEase') ? state.netEase : [],
        qqMusic: isPlatformEnabled('qqMusic') ? state.qqMusic : [],
      }));
      void this.loadPlaylistById();
    });
    this.unsubscribeSources = () => {
      stopUI();
      stopServices();
      void dispose();
    };
    _netinfo.fetch().then(({isConnected}) => {
      if (!this.active) return;
      this.setState(
        {
          isConnected,
        },
        () => {
          this.loadStorage();
          this.loadPlaylistById();
        },
      );
    });
    this.loginedListener = events.emitter.addListener(names.UserLogined, () => {
      clearTimeout(this.loginTimer);
      this.loginTimer = setTimeout(() => {
        this.loadStorage();
        this.loadPlaylistById();
      }, 500);
    });
    this.playlistSetOrderListener = events.emitter.addListener(
      names.PlaylistSetOrder,
      ({index, api}) => {
        if (this.state.autoSetPlaylistOrder === true) {
          this.collectPlaylistOrder({
            index,
            api,
          });
        }
      },
    );
    this.setStateListener = events.emitter.addListener(names.SetHomeState, (t) => {
      this.setState(t);
    });
    this.loadOrder();
    this.happyBirthday().catch((error) => log('生日检查失败', errorMessage(error)));
    this.netEaseRefreshLogin();
  }
  componentWillUnmount() {
    this.active = false;
    clearTimeout(this.loginTimer);
    this.loginedListener?.remove();
    this.playlistSetOrderListener?.remove();
    this.setStateListener?.remove();
    this.unsubscribeSources?.();
  }
  render() {
    const state = this.state;
    const {netEase, qqMusic, apisOrder} = state;
    return (
      <ReactNative.View style={M.container}>
        <Index.Background />
        {this.renderHeader()}
        <FadingEdge top={0}>
          <Playlists
            apisOrder={apisOrder.filter((api) =>
              api === 'custom' ? !!getContext().get('playlists') : isPlatformEnabled(api),
            )}
            navigation={this.props.navigation}
            netEase={netEase}
            qqMusic={qqMusic}
            Playlist={this.Playlist}
            onRefresh={this.loadPlaylistById}
          />
        </FadingEdge>
      </ReactNative.View>
    );
  }
}
export default Home;
const M = ReactNative.StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: constants.STATUS_BAR_HEIGHT + 42,
  },
  compCon: {
    paddingVertical: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
});
