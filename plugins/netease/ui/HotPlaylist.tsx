import * as React from 'react';
import {playlistRoute} from '../../../src/host/shared/catalog-ui/services/entityRoutes';
import * as reactNativeLargelist from '../../../src/host/shared/rewind-ui/components/Scrolling';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
import ParallaxList from '../../../src/host/shared/rewind-ui/components/ParallaxList';
import providers from '../../../src/host/shared/catalog-ui/services/providers';
import MediaRow from '../../../src/host/shared/rewind-ui/components/MediaRow';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import EntitySearchResults from '../../../src/host/shared/catalog-ui/EntitySearchResults';
import * as services from '../../../src/host/shared/catalog-ui/services/index';
import PlaylistFilters from '../../../src/host/shared/catalog-ui/playlists/PlaylistFilters';
import type {Playlist} from '../../../src/host/shared/rewind-ui/storage/models';
import type {ScreenProps} from '../../../src/host/shared/rewind-ui/navigation/types';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
const type = '全部歌单';
interface State {
  data: Playlist[];
  loading: boolean;
  mainModalShow: boolean;
  type: string;
  page: number;
  search: string;
  submittedSearch: string;
  error?: string;
}
class HotPlaylist extends React.PureComponent<ScreenProps<'HotPlaylist'>, State> {
  _list: reactNativeLargelist.LargeList<Playlist> | null = null;
  _savedType: string | null = null;
  requestId = 0;
  pending = false;
  onTop = () => {
    this._list?.scrollTo({
      x: 0,
      y: 0,
    });
  };
  state: State = {
    data: [],
    loading: true,
    mainModalShow: false,
    type: this.props.route.params?.category ?? type,
    page: 0,
    search: '',
    submittedSearch: '',
  };
  getPlaylists = async (e?: string) => {
    const request = ++this.requestId;
    this.pending = false;
    try {
      const {code, playlists} = await services.Netease.topPlaylist({
        category: e,
      });
      if (request !== this.requestId) return;
      if (code !== 200 || !playlists) throw new Error('歌单读取失败（' + code + '）');
      if (code === 200 && playlists) {
        this.setState({
          data: playlists,
          loading: false,
        });
      }
      this._list?.endLoading();
    } catch (error) {
      if (request === this.requestId) {
        this.setState({loading: false});
        this.setState({error: errorMessage(error)});
      }
    }
  };
  getMore = async () => {
    if (this.pending || this.state.loading || this.state.error) return;
    this.pending = true;
    const request = this.requestId;
    const page = this.state.page + 1;
    try {
      await this.morePlaylists(this.state.type, page);
    } finally {
      if (request === this.requestId) this.pending = false;
    }
  };
  morePlaylists = async (e: string, t: number) => {
    const request = this.requestId;
    try {
      const {code, playlists} = await services.Netease.topPlaylist({
        category: e,
        offset: 30 * t,
      });
      if (request !== this.requestId) return;
      if (code !== 200 || !playlists) throw new Error('歌单读取失败（' + code + '）');
      if (code === 200 && playlists) {
        this.setState((state) => ({
          data: state.data.concat(playlists),
          loading: false,
          page: t,
        }));
      }
      this._list?.endLoading(!playlists?.length);
    } catch (error) {
      if (request === this.requestId) {
        this._list?.endLoading();
        this.setState({error: errorMessage(error)});
      }
    }
  };
  onType = (e: string) => {
    this.setState({
      type: e,
      mainModalShow: false,
      loading: true,
      data: [],
      page: 0,
      search: '',
      submittedSearch: '',
      error: undefined,
    });
    this.getPlaylists(e);
    this.onTop();
  };
  Playlist = (playlist: Playlist) => {
    const route = playlistRoute({playlist, api: providers.netEase});
    if (route) this.props.navigation.navigate('PlaylistPage', route);
  };
  onChangeText = (search: string) => {
    this.setState({
      search,
    });
  };
  onSubmitEditing = () => {
    const search = this.state.search;
    if (search?.length > 0) {
      this.setState({
        submittedSearch: search,
      });
    }
  };
  onSearch = () => {
    this.requestId++;
    this._savedType = this.state.type;
    this.setState({
      type: 'search',
      mainModalShow: false,
      submittedSearch: '',
      loading: false,
    });
  };
  _renderIndexPath = ({row}: {row: number}) => {
    const data = this.state.data;
    return this._renderItem({
      item: data[row],
      index: row,
    });
  };
  _renderItem = ({item, index}: {item: Playlist; index: number}) => {
    return (
      <MediaRow
        key={index}
        title={item.name ?? ''}
        subtitle={[item.creator?.nickname, item.playCount]
          .filter((value) => value != null && value !== '')
          .join(' · ')}
        artwork={neteaseArtwork(item.coverImgUrl, 200)}
        onPress={() => {
          return this.Playlist(item);
        }}
      />
    );
  };
  componentDidMount() {
    this.getPlaylists(this.props.route.params?.category);
  }
  componentWillUnmount() {
    this.requestId++;
  }
  render() {
    const state = this.state;
    const {loading, type, data, mainModalShow, search} = state;
    return (
      <components.PageContainer
        largeTitle={type !== 'search'}
        goBack={() => {
          return this.props.navigation.goBack();
        }}
        onTop={this.onTop}
        title={type}
        rightIcon={{
          name: icons.TAG_OUTLINE,
          accessibilityLabel: '筛选歌单',
          onPress: () => {
            return this.setState({
              mainModalShow: !mainModalShow,
            });
          },
        }}
        textInput={type === 'search'}
        onChangeText={this.onChangeText}
        onSubmitEditing={this.onSubmitEditing}
        searchText={search}
        forceShowTextInput={type === 'search'}
        disabledTextInputBtn={true}
        headerBlur={true}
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
        {type === 'search' ? (
          <EntitySearchResults
            kind="playlists"
            api={providers.netEase}
            search={this.state.submittedSearch}
            index={3}
            navigation={this.props.navigation}
          />
        ) : (
          <reactNativeLargelist.LargeList
            contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 16}}
            ref={(t) => {
              this._list = t;
            }}
            data={[
              {
                items: data,
              },
            ]}
            onLoading={this.getMore}
            renderFooter={() =>
              this.state.error ? (
                <components.TextButton
                  text={this.state.error + ' · 重试'}
                  onPress={() =>
                    this.setState({error: undefined}, () => {
                      if (this.state.data.length) void this.getMore();
                      else void this.getPlaylists(this.state.type);
                    })
                  }
                />
              ) : null
            }
            loadingFooter={ParallaxList}
            renderIndexPath={this._renderIndexPath}
          />
        )}
        <PlaylistFilters
          visible={mainModalShow}
          onClose={() => {
            return this.setState({
              mainModalShow: false,
            });
          }}
          onType={this.onType}
          currentType={type}
          onSearch={this.onSearch}
        />
      </components.PageContainer>
    );
  }
}
export default HotPlaylist;
