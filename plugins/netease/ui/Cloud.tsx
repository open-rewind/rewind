import {themedStyles} from '../../../src/host/shared/rewind-ui/theme/useDisplayColors';
import {DisplayThemeContext} from '@openrewind/core';
import {insertTracks, playTracks} from '../../../src/host/shared/rewind-ui/player/commands';
import SongRow from '../../../src/host/shared/rewind-ui/features/tracks/SongRow';
import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import * as React from 'react';
import {FlatList, StyleSheet, View} from 'react-native';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
import Text from '../../../src/host/shared/rewind-ui/components/Text';
import TrackListPlaceholder from '../../../src/host/shared/rewind-ui/components/TrackListPlaceholder';
import providers from '../../../src/host/shared/catalog-ui/services/providers';
import locales from '../../../src/host/shared/rewind-ui/locales/index';
import * as services from '../../../src/host/shared/catalog-ui/services/index';
import '../../../src/host/shared/rewind-ui/utils/types';
import * as trackInfo from '../../../src/host/shared/catalog-ui/services/trackInfo';
import artwork from '../../../src/host/shared/catalog-ui/services/artistInfo';
import type {ScreenProps} from '../../../src/host/shared/rewind-ui/navigation/types';
import type {TrackFields} from '../../../src/host/shared/catalog-ui/services/track';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
interface State {
  data: TrackFields[];
  loading: boolean;
  error?: string;
}
class Cloud extends React.Component<ScreenProps<'Cloud'>, State> {
  static contextType = DisplayThemeContext;

  list = React.createRef<FlatList<TrackFields>>();
  requests = new AbortController();
  state: State = {data: [], loading: true};
  getList = async () => {
    const {signal} = this.requests;
    this.setState({loading: true, error: undefined});
    try {
      const response = await services.Netease.withSignal(signal).cloud();
      if (signal.aborted) return;
      if (response?.code === 301) {
        toast(locales.NETEASE_NOT_LOGIN);
        this.props.navigation.navigate('NeteaseLogin');
        return;
      }
      if (response?.code !== 200 || !response.data) {
        throw new Error(response?.message || locales.ERROR);
      }
      this.setState({
        data: response.data.map((song) => ({
          name: song.songName,
          id: song.songId,
          title: song.songName,
          singer: song.artist,
          duration: song.simpleSong.dt,
          coverUrl: artwork.netEase(
            {album: song.simpleSong.album, al: song.simpleSong.al},
            'small',
          ),
          ar: [
            {
              id: -1,
              name: song.artist,
            },
          ],
          albumname: song.album,
        })),
      });
    } catch (error) {
      if (!signal.aborted) this.setState({error: errorMessage(error)});
    } finally {
      if (!signal.aborted) this.setState({loading: false});
    }
  };
  onTop = () => {
    this.list.current?.scrollToOffset({offset: 0});
  };
  _renderItem = ({item, index}: {item: TrackFields; index: number}) => {
    const a = trackInfo.extractFullInfo(item);
    return (
      <SongRow
        index={index}
        img={a.img}
        song={a.song}
        album={a.album}
        singer={a.singer}
        onPress={() => {
          return this.playMusic(item, index);
        }}
        addToQueue={() => {
          return this.addToQueue(item);
        }}
      />
    );
  };
  addToQueue = (data: TrackFields) => {
    const api = providers.netEase;
    insertTracks({tracks: [data], api});
  };
  playMusic = (e: TrackFields, t: number) => {
    const data = this.state.data;
    playTracks({song: e, tracks: data, index: t, api: providers.netEase});
  };
  componentDidMount() {
    this.getList();
  }
  componentWillUnmount() {
    this.requests.abort();
  }
  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const styles = resolveStyles(themeColors);

    const {data, error, loading} = this.state;
    return (
      <components.PageContainer
        largeTitle
        goBack={() => {
          return this.props.navigation.goBack();
        }}
        onTop={this.onTop}
        title={locales.CLOUD_DRIVE}
      >
        <FlatList
          ref={this.list}
          data={data}
          keyExtractor={(item, index) => `${item.id ?? ''}:${index}`}
          renderItem={this._renderItem}
          ListEmptyComponent={
            loading ? (
              <TrackListPlaceholder />
            ) : (
              <View style={styles.status}>
                <Text selectable={!!error} style={styles.caption}>
                  {error ?? '云盘暂无歌曲'}
                </Text>
                {error && (
                  <components.TextButton text={locales.RETRY_ACCOUNT} onPress={this.getList} />
                )}
              </View>
            )
          }
        />
      </components.PageContainer>
    );
  }
}
const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    status: {alignItems: 'center', padding: 20, gap: 12},
    caption: {color: themeColors.secondaryText, textAlign: 'center'},
  }),
);
export default Cloud;
