import {showTrackDetails} from '../modals/commands';
import {insertTracks, playTracks} from '../player/commands';
import {toast} from '../native/toast';
import * as React from 'react';
import * as components from '../components/index';
import providers from '../services/providers';
import names from '../events/names';
import icons from '../theme/icons';
import locales from '../locales/index';
import * as events from '../events/index';
import * as utils from '../utils/index';
import mediaStore from '../native/mediaStore';
import Text from '../components/Text';
import {errorMessage} from '../utils/types';
import LocalMusicList from '../features/library/LocalMusicList';
import type {ScreenProps} from '../navigation/types';
import type {MediaTrack} from '../native/mediaStore';
import type {Subscription} from '../events/Emitter';
const h = {
  time: 'random',
  random: 'song',
  song: 'artist',
  artist: 'album',
  album: 'time',
} as const;
class LocalMusic extends React.Component<
  ScreenProps<'LocalMusic'>,
  {
    playList: MediaTrack[] | null;
    oriList: MediaTrack[];
    sortMode: keyof typeof h;
    error: string | null;
  }
> {
  listParent: LocalMusicList | null = null;
  deleteReciver!: Subscription;
  mounted = false;
  state: {
    playList: MediaTrack[] | null;
    oriList: MediaTrack[];
    sortMode: keyof typeof h;
    error: string | null;
  } = {
    playList: null,
    oriList: [],
    sortMode: 'time',
    error: null,
  };
  loadPlayList = () => {
    this.setState({error: null, playList: null});
    mediaStore
      .getPlayList()
      .then((e) => {
        if (this.mounted) {
          const t = e.data.filter((e) => e.duration / 1000 > 30 && !e.path.includes('record'));
          t.reverse();
          this.setState({
            oriList: t,
            playList: t,
          });
        }
      })
      .catch((error) => {
        if (this.mounted) this.setState({error: errorMessage(error), playList: []});
      });
  };
  goBack = () => {
    return this.props.navigation.goBack();
  };
  onSort = () => {
    let e;
    const state = this.state;
    const {sortMode, oriList} = state;
    const sortMode_1 = h[sortMode];
    switch (sortMode_1) {
      case 'time':
        e = locales.DEFAULT_ORDER;
        this.setState({
          playList: oriList,
        });
        break;
      case 'song':
        e = locales.SONG_ORDER;
        this.searchSong(':1');
        break;
      case 'artist':
        e = locales.ARTIST_ORDER;
        this.searchSong(':2');
        break;
      case 'album':
        e = locales.ALBUM_ORDER;
        this.searchSong(':3');
        break;
      case 'random':
        e = locales.RANDOM_ORDER;
        this.searchSong(':4');
    }
    toast(e);
    this.setState({
      sortMode: sortMode_1,
    });
  };
  searchSong = (e: string) => {
    const oriList = this.state.oriList;
    if (oriList) {
      const a = utils.filterHelper.search(oriList, e);
      this.setState({
        playList: a,
      });
    }
  };
  onTop = () => {
    this.listParent?.onTop();
  };
  componentDidMount() {
    this.mounted = true;
    this.deleteReciver = events.emitter.addListener(names.DeleteFromLocal, ({deleteIndex}) => {
      const playList = this.state.playList;
      if (playList) {
        const n = playList.filter((e, t) => deleteIndex !== t);
        this.setState({
          playList: n,
        });
      }
    });
    this.loadPlayList();
  }
  componentWillUnmount() {
    this.mounted = false;
    this.deleteReciver.remove();
  }
  render() {
    return (
      <components.PageContainer
        title={locales.LOCAL_MUSIC}
        goBack={this.goBack}
        onTop={this.onTop}
        onChangeText={(t) => {
          return this.searchSong(t);
        }}
        rightIcon={[
          {
            name: icons.SORT_VARIANT,
            onPress: this.onSort,
          },
          {
            name: icons.MAGNIFY,
          },
        ]}
      >
        {this.state.error ? (
          <>
            <Text style={{padding: 20}}>{this.state.error}</Text>
            <components.TextButton text="重试" onPress={this.loadPlayList} />
          </>
        ) : (
          <LocalMusicList
            data={this.state.playList ?? undefined}
            playMusic={(t, a) => {
              return this.playMusic(t, a);
            }}
            onDetail={function (item, t) {
              return showTrackDetails({song: item, index: t, api: providers.local});
            }}
            addToQueue={function (e) {
              return insertTracks({tracks: [e], api: providers.local});
            }}
            ref={(instance) => {
              this.listParent = instance;
            }}
          />
        )}
      </components.PageContainer>
    );
  }
  playMusic(item: MediaTrack, _index?: number) {
    const playList = this.state.playList;
    if (!playList) return;
    const a = playList;
    const r = playList.findIndex((t) => t.id === item.id);
    playTracks({song: item, tracks: a, index: r, api: providers.local});
  }
}
export default LocalMusic;
