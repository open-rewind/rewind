import {showTrackDetails} from '../../src/host/shared/rewind-ui/modals/commands';
import {toast} from '../../src/host/shared/rewind-ui/native/toast';
import * as React from 'react';
import * as components from '../../src/host/shared/rewind-ui/components';
import icons from '../../src/host/shared/rewind-ui/theme/icons';
import locales from '../../src/host/shared/rewind-ui/locales';
import names from '../../src/host/shared/rewind-ui/events/names';
import {emitter} from '../../src/host/shared/rewind-ui/events';
import filterHelper from '../../src/host/shared/rewind-ui/utils/filterHelper';
import Text from '../../src/host/shared/rewind-ui/components/Text';
import {errorMessage} from '../../src/host/shared/rewind-ui/utils/types';
import {getContext} from '../../src/host/shared/rewind-ui/runtime';
import type {ScreenProps} from '../../src/host/shared/rewind-ui/navigation/types';
import type {Subscription} from '../../src/host/shared/rewind-ui/events/Emitter';
import type {Playback, Queue, Track} from '@openrewind/music';
import LocalMusicList from './LocalMusicList';
import {manifest} from './index';

export interface MediaTrack {
  id: string;
  title: string;
  singer: string;
  album: string;
  duration: number;
  path: string;
  track: Track;
}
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
  deletion?: Subscription;
  request?: AbortController;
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
  loadPlayList = async () => {
    this.request?.abort();
    const request = (this.request = new AbortController());
    this.setState({error: null, playList: null});
    try {
      const source = getContext().sources.get(manifest.id);
      if (!source) throw new Error('本地音乐插件未启用');
      const {tracks} = await source.search('', {signal: request.signal});
      if (request.signal.aborted) return;
      const list = tracks
        .flatMap((track): MediaTrack[] => {
          const path = track.catalogTrack?.path ?? '';
          if (path.includes('record') || (track.durationMs ?? 0) <= 30000) return [];
          return [
            {
              id: track.ref.trackId,
              title: track.title,
              singer: track.artists.join(' / '),
              album: track.album ?? '',
              duration: track.durationMs ?? 0,
              path,
              track,
            },
          ];
        })
        .reverse();
      this.setState({oriList: list, playList: list});
    } catch (error) {
      if (!request.signal.aborted) this.setState({error: errorMessage(error), playList: []});
    }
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
      const a = filterHelper.search(oriList, e);
      this.setState({
        playList: a,
      });
    }
  };
  onTop = () => {
    this.listParent?.onTop();
  };
  componentDidMount() {
    this.deletion = emitter.addListener(names.DeleteFromLocal, ({trackId}) => {
      const keep = (entry: MediaTrack) => entry.id !== trackId;
      this.setState(({oriList, playList}) => ({
        oriList: oriList.filter(keep),
        playList: playList?.filter(keep) ?? null,
      }));
    });
    this.loadPlayList();
  }
  componentWillUnmount() {
    this.request?.abort();
    this.deletion?.remove();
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
            onDetail={(item) => {
              showTrackDetails({song: {...item, sourceRef: item.track.ref}, api: 'local'});
            }}
            addToQueue={this.addToQueue}
            ref={(instance) => {
              this.listParent = instance;
            }}
          />
        )}
      </components.PageContainer>
    );
  }
  playMusic(item: MediaTrack, _index?: number) {
    const list = this.state.playList;
    if (!list) return;
    const index = list.findIndex((entry) => entry.id === item.id);
    if (index < 0) return;
    return this.play(async (queue, playback) => {
      queue.replace(
        list.map(({track}) => track),
        index,
      );
      await playback.play();
    });
  }

  addToQueue = (item: MediaTrack) =>
    this.play(async (queue, playback) => {
      const empty = queue.snapshot().entries.length === 0;
      queue.insertNext([item.track]);
      if (empty) await playback.play();
    });

  async play(command: (queue: Queue, playback: Playback) => Promise<void>) {
    try {
      const ctx = getContext();
      const queue = ctx.get('queue');
      const playback = ctx.get('playback');
      if (!queue || !playback) throw new Error('播放服务未启用');
      await command(queue, playback);
    } catch (error) {
      toast(errorMessage(error));
    }
  }
}
export default LocalMusic;
