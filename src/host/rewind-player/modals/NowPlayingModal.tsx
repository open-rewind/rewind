import {
  choosePlaylist,
  showTrackDetails,
  subscribeModal,
} from '../../shared/rewind-ui/modals/commands';
import {
  moveUpcoming,
  playTracks,
  removeFromPlaybackQueue,
} from '../../shared/rewind-ui/player/commands';
import SongRow from '../../shared/rewind-ui/features/tracks/SongRow';
import Artwork from '../../shared/rewind-ui/components/Artwork';
import * as React from 'react';
import * as ReactNative from 'react-native';
import FadingEdge from '../../shared/rewind-ui/components/FadingEdge';
import * as reactNativeLargelist from '../../shared/rewind-ui/components/Scrolling';
import * as components from '../../shared/rewind-ui/components/index';
import {ITEM_HEIGHT, palette} from '../../shared/rewind-ui/theme/constants';
import icons from '../../shared/rewind-ui/theme/icons';
import tabIcons from '../../shared/rewind-ui/theme/tabIcons';
import * as utils from '../../shared/rewind-ui/utils/index';
import '../../shared/rewind-ui/utils/types';
import * as b from '../../shared/catalog-ui/services/trackInfo';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {Subscription} from '../../shared/rewind-ui/events/Emitter';
import {clearQueue} from '../../shared/rewind-ui/player/commands';
import Text from '../../shared/rewind-ui/components/Text';
import {motion, ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import parseArtist from '../../shared/rewind-ui/utils/parseArtist';
import type {RewindTrack} from '../../shared/catalog-ui/services/cordisTracks';
import {getApi} from '../../shared/catalog-ui/services/trackFields';
import type {PlayMode} from '../../shared/rewind-ui/player/types';

function entryId(track: RewindTrack) {
  if (!track.queueEntryId) throw new Error('播放队列行缺少条目标识');
  return track.queueEntryId;
}
const x = {
  normal: 'normal',
  deleting: 'deleting',
  filtering: 'filtering',
} as const;
type Mode = (typeof x)[keyof typeof x];
interface Props {
  data: readonly TrackFields[];
  api: Provider;
  index: number;
  songItem: TrackFields | null;
  show: boolean;
  order: readonly string[];
  playMode: PlayMode;
  setDisplayNowPlaying(show: boolean): void;
}
class NowPlayingModal extends React.PureComponent<
  Props,
  {filterText: string; filterList: TrackFields[]; mode: Mode; expanded: boolean; presented: boolean}
> {
  static contextType = ReducedMotionContext;
  context = false;
  progress = new ReactNative.Animated.Value(0);
  searchSource: readonly TrackFields[] | null = null;
  searchTracks: TrackFields[] = [];
  sub?: Subscription;
  state = {
    filterText: '',
    filterList: [] as TrackFields[],
    mode: x.normal as Mode,
    expanded: false,
    presented: this.props.show,
  };
  animate = (toValue: number, done?: () => void) => {
    this.progress.stopAnimation();
    if (this.context) {
      this.progress.setValue(toValue);
      done?.();
      return;
    }
    ReactNative.Animated.timing(this.progress, {
      toValue,
      duration: motion.panel,
      useNativeDriver: true,
    }).start(({finished}) => {
      if (finished) done?.();
    });
  };
  toggleExpanded = () => {
    ReactNative.Keyboard.dismiss();
    if (!this.context)
      ReactNative.LayoutAnimation.configureNext(ReactNative.LayoutAnimation.Presets.easeInEaseOut);
    this.setState((state) => ({
      expanded: !state.expanded,
      mode: x.normal,
      filterText: '',
      filterList: [],
    }));
  };
  handledBack = () => {
    return (
      this.state.mode !== x.normal &&
      (this.setState({
        mode: x.normal,
        filterText: '',
        filterList: [],
      }),
      true)
    );
  };
  onClose = () => {
    ReactNative.Keyboard.dismiss();
    if (this.handledBack()) return;
    if (this.state.expanded) this.toggleExpanded();
    else this.forceClose();
  };
  forceClose = () => {
    const props = this.props;
    const e_setDisplayNowPlaying = props.setDisplayNowPlaying;
    if (props.show !== false) {
      e_setDisplayNowPlaying(false);
    }
  };
  onSubmitEditing = () => {
    const filterText = this.state.filterText;
    const data = this.props.data;
    if (filterText.length > 0) {
      if (this.searchSource !== data) {
        this.searchSource = data;
        this.searchTracks = data.map((track) => ({...track}));
      }
      const filterList = utils.filterHelper.quickSearch(this.searchTracks, filterText);
      this.setState({
        filterList,
      });
    } else {
      this.setState({
        filterList: [],
      });
    }
  };
  onChangeText = (filterText: string) => {
    this.setState(
      {
        filterText,
      },
      this.onSubmitEditing,
    );
  };
  changePlaylist = function () {
    choosePlaylist();
  };
  onMode = (mode: Mode) => {
    if (mode !== x.filtering) ReactNative.Keyboard.dismiss();
    this.setState((state) => ({
      mode,
      expanded: true,
      filterText: mode === x.normal ? '' : state.filterText,
      filterList: mode === x.normal ? [] : state.filterList,
    }));
  };
  renderTools = () => {
    switch (this.state.mode) {
      case x.normal:
        return (
          <React.Fragment>
            <components.Icon
              name={icons.MAGNIFY}
              accessibilityLabel="搜索队列"
              accessibilityRole="button"
              style={{minWidth: 48, minHeight: 48}}
              onPress={() => {
                return this.onMode(x.filtering);
              }}
            />
            <components.Icon
              name={tabIcons.DISC.name}
              accessibilityLabel="切换歌单"
              accessibilityRole="button"
              style={{minWidth: 48, minHeight: 48}}
              onPress={this.changePlaylist}
            />
            <QueueButton label="编辑队列" onPress={() => this.onMode(x.deleting)} />
          </React.Fragment>
        );
      case x.deleting:
        return (
          <React.Fragment>
            <QueueButton label="完成" onPress={() => this.onMode(x.normal)} />
            <QueueButton label="清空队列" onPress={this.onClear} />
          </React.Fragment>
        );
      case x.filtering:
        return (
          <React.Fragment>
            <components.Icon
              name={icons.ARROW_LEFT}
              accessibilityLabel="退出队列搜索"
              style={{minWidth: 48, minHeight: 48}}
              onPress={() => {
                return this.onMode(x.normal);
              }}
            />
            <components.Input
              autoFocus={true}
              style={E.textInput}
              onChangeText={this.onChangeText}
              onSubmitEditing={this.onSubmitEditing}
              placeholder="搜索队列"
              accessibilityLabel="搜索队列"
            />
          </React.Fragment>
        );
    }
  };
  onClear = () => {
    clearQueue();
    this.forceClose();
  };
  upcomingTracks = (current: string) => {
    const {order, data} = this.props;
    const position = order.indexOf(current);
    const tracksById = new Map(data.map((track) => [entryId(track), track]));
    return [...order.slice(position + 1), ...order.slice(0, position)].flatMap(
      (id) => tracksById.get(id) ?? [],
    );
  };
  renderItem = (item: TrackFields, index: number, count: number) => {
    const o = b.extractFullInfo(item);
    const i = this.getSongRowExtra(item, index);
    const api = getApi(item);
    if (i.deleteBtn) {
      const title = o.song ?? '';
      const id = entryId(item);
      return (
        <ReactNative.View style={E.editRow}>
          <Artwork uri={o.img} style={E.editCover} />
          <Text numberOfLines={1} style={E.editTitle}>
            {title}
          </Text>
          <QueueButton
            icon="arrow-up"
            label={'上移 ' + title}
            disabled={index === 0}
            onPress={() => void moveUpcoming(id, 'earlier')}
          />
          <QueueButton
            icon="arrow-down"
            label={'下移 ' + title}
            disabled={index === count - 1}
            onPress={() => void moveUpcoming(id, 'later')}
          />
          <QueueButton
            icon={icons.WINDOW_CLOSE}
            label={'移出队列 ' + title}
            onPress={i.deleteBtn}
          />
        </ReactNative.View>
      );
    }
    return (
      <SongRow
        song={o.song}
        singer={o.singer}
        album={o.album}
        img={o.img}
        index={null}
        showArtwork
        onPress={() => {
          return this.playFiltedMusic(item, api);
        }}
        alias={o.alias}
        {...i}
      />
    );
  };
  getSongRowExtra = (e: TrackFields, t: number) => {
    const api = getApi(e);
    if (this.state.mode === x.deleting) {
      return {
        deleteBtn:
          entryId(e) === entryId(this.props.data[this.props.index])
            ? undefined
            : () => {
                return this.deleteFromQueue(e, t);
              },
      };
    }
    return {
      detail: function () {
        return showTrackDetails({song: e, index: t, api});
      },
    };
  };
  playFiltedMusic = (e: TrackFields, api: Provider) => {
    const data = this.props.data;
    const o = data.findIndex((t) => entryId(e) === entryId(t));
    if (o < 0) return;
    playTracks({song: data[o], tracks: data, index: o, api});
  };
  deleteFromQueue = (e: TrackFields, _index: number) => {
    const props = this.props;
    const n_api = getApi(e);
    if (entryId(e) !== entryId(props.data[props.index])) {
      removeFromPlaybackQueue({
        item: e,
        api: n_api,
      });
    }
  };
  componentDidMount() {
    if (this.props.show) this.animate(1);
    this.sub = subscribeModal('NowPlayingModal', (t) => {
      if (t.forceClose === true) {
        this.forceClose();
      }
    });
  }
  componentDidUpdate(previous: Props) {
    if (this.props.show && previous.data !== this.props.data && this.state.filterText)
      this.onSubmitEditing();
    if (previous.show === this.props.show) return;
    if (this.props.show) {
      this.setState(
        {presented: true, expanded: false, mode: x.normal, filterText: '', filterList: []},
        () => this.animate(1),
      );
    } else {
      this.searchSource = null;
      this.searchTracks = [];
      this.animate(0, () =>
        this.setState({
          presented: false,
          expanded: false,
          mode: x.normal,
          filterText: '',
          filterList: [],
        }),
      );
    }
  }
  componentWillUnmount() {
    this.progress.stopAnimation();
    this.sub?.remove();
  }
  render() {
    const props = this.props;
    const {songItem, data, playMode} = props;
    const state = this.state;
    const {filterList, filterText} = state;
    if (!songItem || !state.presented) {
      return null;
    }
    const current = b.extractFullInfo(songItem);
    const currentId = entryId(songItem);
    const searching = filterText.length > 0;
    const visibleTracks = searching
      ? filterList.filter((track) => entryId(track) !== currentId)
      : this.upcomingTracks(currentId);
    return (
      <ReactNative.Modal
        animationType="none"
        transparent={true}
        onRequestClose={this.onClose}
        visible={state.presented}
      >
        <ReactNative.View style={{flex: 1, justifyContent: 'flex-end'}}>
          <ReactNative.Animated.View
            pointerEvents="none"
            style={[
              ReactNative.StyleSheet.absoluteFill,
              {backgroundColor: 'rgba(0,0,0,0.6)', opacity: this.progress},
            ]}
          />
          <ReactNative.Pressable
            accessibilityLabel="关闭播放队列"
            onPress={this.forceClose}
            style={ReactNative.StyleSheet.absoluteFill}
          />
          <ReactNative.Animated.View
            style={[
              E.container,
              {
                height: state.expanded ? '92%' : '62%',
                opacity: this.progress,
                transform: [
                  {
                    translateY: this.progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [80, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <ReactNative.View style={E.header}>
              <ReactNative.View style={{flex: 1}}>
                <Text accessibilityRole="header" style={E.title}>
                  播放队列
                </Text>
                <Text style={E.caption}>{data.length} 首</Text>
              </ReactNative.View>
              <components.TouchableBorderless
                accessibilityLabel={state.expanded ? '收起队列' : '展开队列'}
                onPress={this.toggleExpanded}
              >
                <components.Icon
                  name={state.expanded ? icons.FULLSCREEN_EXIT : icons.FULLSCREEN}
                  size={22}
                />
              </components.TouchableBorderless>
              <components.TouchableBorderless
                accessibilityLabel="关闭播放队列"
                onPress={this.forceClose}
              >
                <components.Icon name={icons.WINDOW_CLOSE} size={22} />
              </components.TouchableBorderless>
            </ReactNative.View>
            <ReactNative.View style={E.current}>
              <Artwork uri={current.img} style={E.currentCover} />
              <ReactNative.View style={{flex: 1, gap: 4}}>
                <Text style={E.currentLabel}>当前曲目</Text>
                <Text numberOfLines={1} style={E.currentTitle}>
                  {current.song}
                </Text>
                <Text numberOfLines={1} style={E.caption}>
                  {parseArtist(current.singer)}
                </Text>
              </ReactNative.View>
            </ReactNative.View>
            <ReactNative.View style={E.btnsBar}>{this.renderTools()}</ReactNative.View>
            <Text accessibilityRole="header" style={E.nextLabel}>
              {searching ? '搜索结果' : playMode === 'circulate' ? '队列曲目' : '接下来'}
            </Text>
            <FadingEdge bottom={8}>
              <reactNativeLargelist.LargeList
                key={currentId}
                data={[{items: visibleTracks}]}
                heightForIndexPath={() => ITEM_HEIGHT}
                renderIndexPath={({row}) =>
                  this.renderItem(visibleTracks[row], row, visibleTracks.length)
                }
                keyboardShouldPersistTaps="handled"
                renderEmpty={() => (
                  <Text style={E.empty}>{searching ? '无匹配歌曲' : '没有其他曲目'}</Text>
                )}
              />
            </FadingEdge>
          </ReactNative.Animated.View>
        </ReactNative.View>
      </ReactNative.Modal>
    );
  }
}

function QueueButton({
  label,
  onPress,
  icon,
  disabled,
}: {
  label: string;
  onPress(): void;
  icon?: string;
  disabled?: boolean;
}) {
  return (
    <ReactNative.Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled}}
      disabled={disabled}
      onPress={onPress}
      style={({pressed}) => [E.queueButton, (pressed || disabled) && E.dimmed]}
    >
      {icon ? (
        <components.Icon name={icon} size={21} color={palette.secondaryText} />
      ) : (
        <Text style={E.buttonLabel}>{label}</Text>
      )}
    </ReactNative.Pressable>
  );
}

const E = ReactNative.StyleSheet.create({
  container: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
    paddingBottom: 12,
  },
  title: {fontSize: 20, fontWeight: '700', color: palette.text},
  caption: {fontSize: 12, color: palette.secondaryText},
  header: {
    paddingLeft: 20,
    paddingRight: 8,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  current: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    padding: 12,
    borderRadius: 12,
    backgroundColor: palette.elevated,
  },
  currentCover: {width: 52, height: 52, borderRadius: 8},
  currentLabel: {fontSize: 11, color: palette.accent, fontWeight: '600'},
  currentTitle: {fontSize: 16, color: palette.text, fontWeight: '600'},
  editRow: {flex: 1, paddingLeft: 16, paddingRight: 8, flexDirection: 'row', alignItems: 'center'},
  editCover: {width: 40, height: 40, borderRadius: 6},
  editTitle: {flex: 1, paddingLeft: 10, color: palette.text, fontSize: 15},
  queueButton: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {fontSize: 14, fontWeight: '600', color: palette.accent},
  dimmed: {opacity: 0.4},
  nextLabel: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    fontSize: 15,
    color: palette.text,
    fontWeight: '700',
  },
  empty: {paddingHorizontal: 20, paddingVertical: 12, color: palette.secondaryText},
  btnsBar: {
    height: 48,
    justifyContent: 'space-between',
    alignItems: 'center',
    flexDirection: 'row',
    paddingHorizontal: 15,
    marginBottom: 4,
  },
  textInput: {
    height: '100%',
    flex: 1,
    fontSize: 16,
  },
});
export default NowPlayingModal;
