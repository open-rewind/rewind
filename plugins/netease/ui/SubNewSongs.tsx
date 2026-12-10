import {themedStyles} from '../../../src/host/shared/rewind-ui/theme/useDisplayColors';
import {DisplayThemeContext} from '@openrewind/core';
import * as React from 'react';
import {albumRoute, artistRoute} from '../../../src/host/shared/catalog-ui/services/entityRoutes';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from '../../../src/host/shared/rewind-ui/components/Scrolling';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
import MediaRow from '../../../src/host/shared/rewind-ui/components/MediaRow';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import locales from '../../../src/host/shared/rewind-ui/locales/index';
import * as services from '../../../src/host/shared/catalog-ui/services/index';
import * as utils from '../../../src/host/shared/rewind-ui/utils/index';
import queue from '../../../src/host/shared/rewind-ui/player/videoActions';
import ArtistHeader from '../../../src/host/shared/catalog-ui/artists/ArtistHeader';
import type {NewWork} from '../../../src/host/shared/catalog-ui/artists/ArtistHeader';
import type {ScreenProps, Navigation} from '../../../src/host/shared/rewind-ui/navigation/types';
import type {responses} from '../../../src/host/shared/catalog-ui/services/netease/responses';
import type * as z from 'zod/mini';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
import Text from '../../../src/host/shared/rewind-ui/components/Text';
type NewVideo = NonNullable<z.output<typeof responses.sub_new_mv>['data']>['newWorks'][number];
const h = (songData: {publishTime?: number}[]) => {
  const t = [0];
  songData.forEach((n, r) => {
    if (r !== 0) {
      const a = songData[r - 1];
      if (!utils.timeFormatter.isSameDay(n.publishTime, a.publishTime)) {
        t.push(r);
      }
    }
  });
  return t;
};
interface State {
  songData: NewWork[];
  mvData: NewVideo[];
  dateIds: number[];
  showingMV: boolean;
  songsLoaded: boolean;
  mvLoaded: boolean;
  songsError: string | null;
  mvError: string | null;
}
class SubNewSongs extends React.PureComponent<
  Pick<ScreenProps<'SubNewSongs'>, 'route'> & {navigation: Navigation},
  State
> {
  static contextType = DisplayThemeContext;

  scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  songRequest = 0;
  mvRequest = 0;
  state: State = {
    songData: [],
    mvData: [],
    dateIds: [],
    showingMV: false,
    songsLoaded: false,
    mvLoaded: false,
    songsError: null,
    mvError: null,
  };
  loadSongs = async () => {
    const request = ++this.songRequest;
    this.setState({songsLoaded: false, songsError: null});
    try {
      const response = await services.Netease.sub_new_songs();
      if (request !== this.songRequest) return;
      if (response.code !== 200 || !response.data?.newWorks)
        throw new Error(response.message || response.msg || `关注新歌读取失败（${response.code}）`);
      const songData = response.data.newWorks;
      this.setState({
        songData,
        dateIds: h(songData),
      });
    } catch (error) {
      if (request === this.songRequest) this.setState({songsError: errorMessage(error)});
    } finally {
      if (request === this.songRequest) this.setState({songsLoaded: true});
    }
  };
  loadMV = async () => {
    const request = ++this.mvRequest;
    this.setState({mvLoaded: false, mvError: null});
    try {
      const response = await services.Netease.sub_new_mv();
      if (request !== this.mvRequest) return;
      if (response.code !== 200 || !response.data?.newWorks)
        throw new Error(response.message || response.msg || `音画读取失败（${response.code}）`);
      this.setState({
        mvData: response.data.newWorks,
      });
    } catch (error) {
      if (request === this.mvRequest) this.setState({mvError: errorMessage(error)});
    } finally {
      if (request === this.mvRequest) this.setState({mvLoaded: true});
    }
  };
  onTop = () => {
    this.scrollView?.scrollToBegin();
  };
  onShowingMV = () => {
    this.setState({
      showingMV: !this.state.showingMV,
    });
  };
  renderSection = ({index, publishTime}: {index: number; publishTime?: number}) => {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const v = resolveVStyles(themeColors);

    return (
      <Text accessibilityRole="header" style={[v.section, index > 0 && v.laterSection]}>
        {utils.timeFormatter.localeString(publishTime)}
      </Text>
    );
  };
  renderMV = () => {
    const state = this.state;
    const {mvData} = state;
    const dateIds = h(mvData);
    return mvData.map((e, t) => (
      <React.Fragment key={e.mvId ?? t}>
        {dateIds.indexOf(t) > -1 &&
          this.renderSection({
            index: t,
            publishTime: e.publishTime,
          })}
        <MediaRow
          artwork={neteaseArtwork(e.mvCoverUrl, 200)}
          title={e.mvName ?? ''}
          subtitle={[
            e.artistName,
            e.duration == null ? undefined : utils.timeFormatter.parseTime(e.duration / 1000),
          ]
            .filter(Boolean)
            .join(' · ')}
          onPress={function () {
            return queue.playMV(e.mvId!, 'netEase');
          }}
        />
      </React.Fragment>
    ));
  };
  renderSongs = () => {
    const state = this.state;
    const {songData, dateIds} = state;
    return songData.map((item, t) => (
      <React.Fragment key={item.blockTitle.resourceId ?? t}>
        {dateIds.indexOf(t) > -1 &&
          this.renderSection({
            index: t,
            publishTime: item.publishTime,
          })}
        <ArtistHeader
          item={item}
          onAlbum={() => {
            return this.onAlbum(item);
          }}
          onArtist={() => {
            return this.onArtist(item);
          }}
        />
      </React.Fragment>
    ));
  };
  onAlbum = ({songLists}: NewWork) => {
    const item = songLists[0]?.al;
    const album = item && albumRoute('netEase', item);
    if (album) this.props.navigation.navigate('AlbumPage', album);
  };
  onArtist = ({songLists}: NewWork) => {
    const item = songLists[0].ar![0];
    if (!item.name) return;
    const artist = artistRoute('netEase', {...item, name: item.name});
    if (artist) this.props.navigation.navigate('ArtistPage', artist);
  };
  componentDidMount() {
    this.loadSongs();
    this.loadMV();
  }
  componentWillUnmount() {
    this.songRequest++;
    this.mvRequest++;
  }
  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const v = resolveVStyles(themeColors);

    const state = this.state;
    const {showingMV} = state;
    const loaded = showingMV ? state.mvLoaded : state.songsLoaded;
    const error = showingMV ? state.mvError : state.songsError;
    const items = showingMV ? state.mvData : state.songData;
    return (
      <components.PageContainer
        largeTitle
        title={showingMV ? locales.ARTIST_MV : locales.SUB_NEW_SONGS}
        goBack={this.props.navigation.goBack}
        onTop={this.onTop}
        rightIcon={
          showingMV
            ? {
                name: icons.MUSIC_CIRCLE_OUTLINE,
                accessibilityLabel: locales.SUB_NEW_SONGS,
                onPress: this.onShowingMV,
              }
            : {
                name: icons.VIDEO_OUTLINE,
                accessibilityLabel: locales.ARTIST_MV,
                onPress: this.onShowingMV,
              }
        }
      >
        {!loaded ? (
          <components.Spinkit />
        ) : error ? (
          <ReactNative.View style={v.status}>
            <Text>{error}</Text>
            <components.TextButton
              text="重试"
              onPress={showingMV ? this.loadMV : this.loadSongs}
              style={{padding: 16}}
            />
          </ReactNative.View>
        ) : items.length > 0 ? (
          <reactNativeSpringScrollview.SpringScrollView
            contentContainerStyle={v.container}
            ref={(t) => {
              this.scrollView = t;
            }}
          >
            {showingMV ? this.renderMV() : this.renderSongs()}
          </reactNativeSpringScrollview.SpringScrollView>
        ) : (
          <ReactNative.View style={v.status}>
            <Text>{showingMV ? '暂无音画' : '暂无新歌'}</Text>
          </ReactNative.View>
        )}
      </components.PageContainer>
    );
  }
}
const resolveVStyles = themedStyles((themeColors) =>
  ReactNative.StyleSheet.create({
    status: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20},
    container: {paddingHorizontal: 20, paddingBottom: 16},
    section: {fontSize: 19, fontWeight: '700', color: themeColors.text, marginBottom: 8},
    laterSection: {marginTop: 18},
  }),
);
export default SubNewSongs;
