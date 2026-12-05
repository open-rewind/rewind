import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import Text from '../../../src/host/shared/rewind-ui/components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
import providers from '../../../src/host/shared/catalog-ui/services/providers';
import * as constants from '../../../src/host/shared/rewind-ui/theme/constants';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import locales from '../../../src/host/shared/rewind-ui/locales/index';
import * as services from '../../../src/host/shared/catalog-ui/services/index';
import * as types from '../../../src/host/shared/rewind-ui/utils/types';
import styles from '../../../src/host/shared/rewind-ui/features/account/styles';
import type {ScreenProps, UserProfile} from '../../../src/host/shared/rewind-ui/navigation/types';
import type {Playlist} from '../../../src/host/shared/rewind-ui/storage/models';
import type {TrackId} from '../../../src/host/shared/catalog-ui/services/track';
interface State {
  loading: boolean;
  error?: string;
  profile: Partial<UserProfile>;
  playlist: Playlist[];
  listenSongs?: number;
  peopleCanSeeMyPlayRecord?: boolean;
}
class UserInfo extends React.PureComponent<ScreenProps<'UserInfo'>, State> {
  state: State = {
    loading: true,
    profile: {},
    playlist: [],
    listenSongs: 0,
    peopleCanSeeMyPlayRecord: false,
  };
  getInfo = async (id: TrackId) => {
    const response = await services.Netease.user_detail(id);
    if (!response?.profile)
      throw new Error(
        response?.code === 301 ? locales.NETEASE_NOT_LOGIN : response?.message || locales.ERROR,
      );
    this.setState({
      profile: response.profile,
      listenSongs: response.listenSongs,
      peopleCanSeeMyPlayRecord: response.peopleCanSeeMyPlayRecord,
    });
    await this.getPlaylist(id);
  };
  getPlaylist = async (id: TrackId) => {
    const response = await services.Netease.user_playlist(id);
    if (!response?.playlist) throw new Error(response?.message || '用户歌单读取失败');
    this.setState({playlist: response.playlist, loading: false});
  };
  onFollow = () => {
    const profile = this.state.profile;
    if (profile.userId == null) return;
    this.props.navigation.navigate('FollowPage', {
      profile: {...profile, userId: profile.userId},
    });
  };
  renderForeground = (nativeOffset: {y: ReactNative.Animated.Value}) => {
    const state = this.state;
    const {profile, listenSongs} = state;
    const {backgroundUrl, avatarUrl, nickname, signature} = profile;
    const transform = [
      {
        translateY: nativeOffset.y.interpolate({
          inputRange: [-constants.DEVICE_WIDTH, 0],
          outputRange: [-constants.DEVICE_WIDTH / 2, 0],
          extrapolate: 'clamp',
        }),
      },
      {
        scale: nativeOffset.y.interpolate({
          inputRange: [-constants.DEVICE_WIDTH, 0],
          outputRange: [2, 1],
          extrapolate: 'clamp',
        }),
      },
    ];
    return (
      <ReactNative.View style={E.foreground}>
        {types.isString(backgroundUrl) && (
          <ReactNative.Animated.Image
            source={{
              uri: backgroundUrl,
            }}
            style={[
              E.background,
              {
                transform,
              },
            ]}
          />
        )}
        <ReactNative.Animated.View
          style={[
            E.overlay,
            {
              transform,
            },
          ]}
        />
        {avatarUrl && (
          <ReactNative.TouchableOpacity onPress={this.onFollow}>
            <ReactNative.Animated.View
              style={{
                padding: 20,
                alignItems: 'center',
              }}
            >
              {React.createElement(styles, {
                imgUrl: avatarUrl,
                nativeOffset,
              })}
              <ReactNative.Animated.View
                style={{
                  alignItems: 'center',
                  opacity: nativeOffset.y.interpolate({
                    inputRange: [-constants.DEVICE_WIDTH / 3, 0],
                    outputRange: [0, 1],
                    extrapolate: 'clamp',
                  }),
                }}
              >
                {nickname ? (
                  <Text numberOfLines={1} style={[E.title]}>
                    {nickname}
                  </Text>
                ) : null}
                {signature ? (
                  <Text numberOfLines={2} style={E.signature}>
                    {signature}
                  </Text>
                ) : null}
              </ReactNative.Animated.View>
            </ReactNative.Animated.View>
          </ReactNative.TouchableOpacity>
        )}
        <ReactNative.View
          style={{
            height: 60,
            width: '100%',
            position: 'absolute',
            bottom: 0,
          }}
        >
          <components.ListItem
            img={null}
            errorIconName={icons.CHART_BAR}
            title={locales.LISTEN_RECORD}
            subtitle={`${listenSongs} ${locales.SONG_COUNT}`}
            onPress={this.onListenRecord}
          />
        </ReactNative.View>
      </ReactNative.View>
    );
  };
  onListenRecord = () => {
    const state = this.state;
    const e_profile = state.profile;
    if (state.peopleCanSeeMyPlayRecord && e_profile.userId != null) {
      this.props.navigation.navigate('ListenRecord', {
        profile: {...e_profile, userId: e_profile.userId},
      });
    } else {
      toast(locales.INVISIBLE);
    }
  };
  onPlaylist = (playlist: Playlist) => {
    this.props.navigation.navigate('Playlist', {
      playlist,
      api: providers.netEase,
    });
  };
  renderItem = ({item, index}: {item: Playlist; index: number}) => {
    return (
      <components.ListItem
        key={index}
        img={`${item.coverImgUrl}?param=200y200`}
        title={item.name}
        subtitle={`${item.trackCount} ${locales.SONG_COUNT}`}
        onPress={() => {
          return this.onPlaylist(item);
        }}
        rightIcon={{
          name: icons.INTERSECTION,
          size: 22,
          onPress: () => {
            return this.onPlaylistIntersection(item);
          },
        }}
      />
    );
  };
  onPlaylistIntersection = (e: Playlist) => {
    this.props.navigation.navigate('PlaylistIntersection', {
      item: e,
    });
  };
  componentDidMount() {
    const params = this.props.route.params;
    if (types.isObject(params)) {
      const t = params.userId;
      if (t != null) {
        void this.getInfo(t).catch((reason) =>
          this.setState({loading: false, error: types.errorMessage(reason)}),
        );
      }
    }
  }
  render() {
    const playlist = this.state.playlist;
    return (
      <ReactNative.View style={E.container}>
        <components.Background />
        <components.HeaderBar title="用户资料" goBack={this.props.navigation.goBack} bold />
        <components.ParallaxScrollView renderForeground={this.renderForeground}>
          {playlist?.length > 0 ? (
            playlist.map((t, index) =>
              this.renderItem({
                item: t,
                index,
              }),
            )
          ) : this.state.loading ? (
            <components.Spinkit style={E.spinkit} />
          ) : (
            <Text style={E.subtitle}>{this.state.error || '暂无公开歌单'}</Text>
          )}
          <components.EmptyFooter />
        </components.ParallaxScrollView>
      </ReactNative.View>
    );
  }
}
export default UserInfo;
const E = ReactNative.StyleSheet.create({
  container: {
    flex: 1,
  },
  foreground: {
    height: constants.DEVICE_WIDTH + 60,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
    paddingBottom: 60,
  },
  background: {
    height: constants.DEVICE_WIDTH,
    width: '100%',
    position: 'absolute',
    top: 0,
  },
  overlay: {
    height: '100%',
    width: '100%',
    position: 'absolute',
    top: 0,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  title: {
    fontWeight: 'bold',
    fontSize: 18,
    marginTop: 15,
    color: '#fff',
  },
  subtitle: {
    textAlign: 'center',
  },
  signature: {
    textAlign: 'center',
    color: '#fff',
  },
  spinkit: {
    height: constants.DEVICE_HEIGHT - constants.DEVICE_WIDTH - 2 * constants.ITEM_HEIGHT,
  },
});
