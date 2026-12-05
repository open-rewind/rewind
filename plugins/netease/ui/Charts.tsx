import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import {playlistRoute} from '../../../src/host/shared/catalog-ui/services/entityRoutes';
import * as React from 'react';
import * as reactNativeSpringScrollview from '../../../src/host/shared/rewind-ui/components/Scrolling';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
import MediaRow from '../../../src/host/shared/rewind-ui/components/MediaRow';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
import providers from '../../../src/host/shared/catalog-ui/services/providers';
import locales from '../../../src/host/shared/rewind-ui/locales/index';
import * as services from '../../../src/host/shared/catalog-ui/services/index';
import '../../../src/host/shared/rewind-ui/utils/index';
import playlists from '../../../src/host/shared/catalog-ui/storage/playlists';
import users from '../../../src/host/shared/catalog-ui/storage/users';
import type {Playlist} from '../../../src/host/shared/rewind-ui/storage/models';
import type {ScreenProps} from '../../../src/host/shared/rewind-ui/navigation/types';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
class Charts extends React.PureComponent<
  ScreenProps<'Charts'>,
  {data: Playlist[]; loading: boolean}
> {
  _scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  state: {data: Playlist[]; loading: boolean} = {
    data: [],
    loading: true,
  };
  onTop = () => {
    this._scrollView?.scrollToBegin();
  };
  getCharts = async () => {
    try {
      const response = await services.Netease.charts();
      if (response?.code !== 200 || !response.list) {
        throw new Error(response?.message || locales.ERROR);
      }
      const stored = await users.getCharts();
      this.setState({
        data: stored?.length === response.list.length ? stored : response.list,
      });
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      this.setState({
        loading: false,
      });
    }
  };
  _renderItem = ({item, index}: {item: Playlist; index: number}) => {
    return (
      <MediaRow
        key={item.id ?? index}
        artwork={neteaseArtwork(item.coverImgUrl, 200)}
        title={item.name ?? ''}
        subtitle={item.trackCount == null ? undefined : `${item.trackCount} ${locales.SONG_COUNT}`}
        onPress={() => {
          return this.Playlist(item, index);
        }}
      />
    );
  };
  Playlist = (playlist: Playlist, t: number) => {
    this.collect(t);
    const route = playlistRoute({playlist, api: providers.netEase, isTopList: true});
    if (route) this.props.navigation.navigate('PlaylistPage', route);
  };
  collect = (e: number) => {
    const data = this.state.data;
    playlists.collectCharts({
      list: data,
      index: e,
    });
    this.getCharts();
  };
  componentDidMount() {
    this.getCharts();
  }
  render() {
    const state = this.state;
    const {loading, data} = state;
    return (
      <components.PageContainer
        largeTitle
        goBack={() => {
          return this.props.navigation.goBack();
        }}
        onTop={this.onTop}
        title={locales.CHARTS}
      >
        {loading && (
          <components.Spinkit
            style={{
              position: 'absolute',
              top: 100,
              bottom: 0,
              left: 0,
              right: 0,
            }}
          />
        )}
        <reactNativeSpringScrollview.SpringScrollView
          contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 16}}
          ref={(t) => {
            this._scrollView = t;
          }}
        >
          {data.map((item, r) =>
            this._renderItem({
              item,
              index: r,
            }),
          )}
        </reactNativeSpringScrollview.SpringScrollView>
      </components.PageContainer>
    );
  }
}
export default Charts;
