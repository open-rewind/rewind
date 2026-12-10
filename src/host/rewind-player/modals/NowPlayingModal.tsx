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
import Artwork from '../../shared/rewind-ui/components/Artwork';
import * as React from 'react';
import * as ReactNative from 'react-native';
import FadingEdge from '../../shared/rewind-ui/components/FadingEdge';
import * as reactNativeLargelist from '../../shared/rewind-ui/components/Scrolling';
import * as components from '../../shared/rewind-ui/components/index';
import parseArtist from '../../shared/rewind-ui/utils/parseArtist';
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
import type {RewindTrack} from '../../shared/catalog-ui/services/cordisTracks';
import {getApi} from '../../shared/catalog-ui/services/trackFields';
import type {ListeningHistory, PlaybackMode, RepeatMode, Track} from '@openrewind/music';

function entryId(track: RewindTrack) {
  if (!track.queueEntryId) throw new Error('播放队列行缺少条目标识');
  return track.queueEntryId;
}
const ROW_HEIGHT = 58;
const x = {
  normal: 'normal',
  deleting: 'deleting',
  filtering: 'filtering',
  history: 'history',
} as const;
type Mode = (typeof x)[keyof typeof x];
interface Props extends PlaybackMode {
  data: readonly TrackFields[];
  api: Provider;
  index: number;
  songItem: TrackFields | null;
  show: boolean;
  order: readonly string[];
  priority?: readonly string[];
  contextOrder?: readonly string[];
  contextTitle?: string;
  onClearUpcoming?(): void;
  onSetShuffle?(enabled: boolean): void;
  onSetRepeat?(repeat: RepeatMode): void;
  history?: ListeningHistory;
  getSourceName?(sourceId: string): string | undefined;
  playHistory?(track: Track): void;
  setDisplayNowPlaying(show: boolean): void;
}
class NowPlayingModal extends React.PureComponent<
  Props,
  {filterText: string; filterList: TrackFields[]; mode: Mode; dragging?: string; target?: string}
> {
  private gesture?: {
    id: string;
    y: number;
    index: number;
    rows: readonly TrackFields[];
    order: readonly string[];
    current: string;
  };
  searchSource: readonly TrackFields[] | null = null;
  searchTracks: TrackFields[] = [];
  sub?: Subscription;
  state: {
    filterText: string;
    filterList: TrackFields[];
    mode: Mode;
    dragging?: string;
    target?: string;
  } = {
    filterText: '',
    filterList: [] as TrackFields[],
    mode: x.normal as Mode,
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
    if (this.gesture) {
      this.finishDrag(false);
      return;
    }
    if (this.handledBack()) return;
    this.forceClose();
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
      filterText: mode === x.normal ? '' : state.filterText,
      filterList: mode === x.normal ? [] : state.filterList,
    }));
  };
  renderTools = () => {
    switch (this.state.mode) {
      case x.normal:
        return (
          <React.Fragment>
            <QueueButton
              label="随机播放"
              icon={icons.SHUFFLE}
              selected={this.props.shuffle}
              onPress={() => this.props.onSetShuffle?.(!this.props.shuffle)}
            />
            <QueueButton
              label={{off: '关闭循环', all: '列表循环', one: '单曲循环'}[this.props.repeat]}
              icon={this.props.repeat === 'one' ? icons.REPEAT_ONCE : 'repeat'}
              selected={this.props.repeat !== 'off'}
              onPress={() =>
                this.props.onSetRepeat?.(
                  {off: 'all', all: 'one', one: 'off'}[this.props.repeat] as RepeatMode,
                )
              }
            />
            {this.props.history && (
              <QueueButton label="历史记录" icon="history" onPress={() => this.onMode(x.history)} />
            )}
            <components.Icon
              name={icons.MAGNIFY}
              color="#fff"
              accessibilityLabel="搜索队列"
              accessibilityRole="button"
              style={{minWidth: 48, minHeight: 48}}
              onPress={() => {
                return this.onMode(x.filtering);
              }}
            />
            <components.Icon
              name={tabIcons.DISC.name}
              color="#fff"
              accessibilityLabel="切换歌单"
              accessibilityRole="button"
              style={{minWidth: 48, minHeight: 48}}
              onPress={this.changePlaylist}
            />
            <QueueButton
              label="编辑队列"
              icon="sort-variant"
              onPress={() => this.onMode(x.deleting)}
            />
          </React.Fragment>
        );
      case x.deleting:
        return (
          <React.Fragment>
            <QueueButton label="完成" onPress={() => this.onMode(x.normal)} />
            <QueueButton label="清空队列" onPress={this.onClear} />
          </React.Fragment>
        );
      case x.history:
        return (
          <QueueButton
            label="返回待播队列"
            icon={icons.ARROW_LEFT}
            onPress={() => this.onMode(x.normal)}
          />
        );
      case x.filtering:
        return (
          <React.Fragment>
            <components.Icon
              name={icons.ARROW_LEFT}
              color="#fff"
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
              placeholderTextColor="#e8e5e9"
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
    const {order, data, contextOrder} = this.props;
    const position = order.indexOf(current);
    const tracksById = new Map(data.map((track) => [entryId(track), track]));
    return (contextOrder ?? [...order.slice(position + 1), ...order.slice(0, position)]).flatMap(
      (id) => tracksById.get(id) ?? [],
    );
  };
  beginDrag = (id: string, y: number, index: number, rows: readonly TrackFields[]) => {
    this.gesture = {
      id,
      y,
      index,
      rows,
      order: this.props.order,
      current: entryId(this.props.data[this.props.index]),
    };
    this.setState({dragging: id, target: id});
  };
  updateDrag = (y: number) => {
    const g = this.gesture;
    if (!g) return;
    const offset = Math.round((y - g.y) / ROW_HEIGHT);
    const target = entryId(g.rows[Math.min(g.rows.length - 1, Math.max(0, g.index + offset))]);
    if (target !== this.state.target) this.setState({target});
    return target;
  };
  finishDrag = (commit: boolean, y?: number) => {
    const g = this.gesture;
    if (!g) return;
    const target = y === undefined ? this.state.target : this.updateDrag(y);
    this.gesture = undefined;
    this.setState({dragging: undefined, target: undefined});
    if (
      commit &&
      target &&
      target !== g.id &&
      this.props.order === g.order &&
      g.current === entryId(this.props.data[this.props.index])
    ) {
      void moveUpcoming(g.id, {toEntryId: target});
    }
  };
  renderItem = (item: TrackFields, index: number, rows: readonly TrackFields[]) => {
    const o = b.extractFullInfo(item);
    const i = this.getSongRowExtra(item, index);
    const api = getApi(item);
    const source = item.sourceRef && this.props.getSourceName?.(item.sourceRef.sourceId);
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
            disabled={index === rows.length - 1}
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
    const id = entryId(item);
    return (
      <ReactNative.View style={[E.editRow, this.state.target === id && E.target]}>
        <ReactNative.Pressable
          accessibilityRole="button"
          onPress={() => this.playFiltedMusic(item, api)}
          onLongPress={i.detail}
          style={E.track}
        >
          <Artwork uri={o.img} style={E.editCover} />
          <ReactNative.View style={{flex: 1}}>
            <Text style={E.trackTitle} numberOfLines={1}>
              {o.song}
            </Text>
            <Text style={E.subtitle} numberOfLines={1}>
              {[parseArtist(o.singer), source].filter(Boolean).join(' · ')}
            </Text>
          </ReactNative.View>
        </ReactNative.Pressable>
        {this.state.mode === x.normal && (
          <ReactNative.View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={'调整顺序 ' + o.song}
            accessibilityActions={[
              {name: 'decrement', label: '上移'},
              {name: 'increment', label: '下移'},
            ]}
            onAccessibilityAction={({nativeEvent}) => {
              if (nativeEvent.actionName === 'decrement' || nativeEvent.actionName === 'increment')
                void moveUpcoming(id, nativeEvent.actionName === 'decrement' ? 'earlier' : 'later');
            }}
            onStartShouldSetResponder={() => true}
            onResponderGrant={({nativeEvent}) => this.beginDrag(id, nativeEvent.pageY, index, rows)}
            onResponderMove={({nativeEvent}) => this.updateDrag(nativeEvent.pageY)}
            onResponderRelease={({nativeEvent}) => this.finishDrag(true, nativeEvent.pageY)}
            onResponderTerminationRequest={() => false}
            onResponderTerminate={() => this.finishDrag(false)}
            style={E.queueButton}
          >
            <components.Icon name="menu" size={22} color="#e8e5e9" />
          </ReactNative.View>
        )}
      </ReactNative.View>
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
    this.sub = subscribeModal('NowPlayingModal', (t) => {
      if (t.forceClose === true) {
        this.forceClose();
      }
    });
  }
  componentDidUpdate(previous: Props) {
    if (
      this.gesture &&
      (this.props.order !== previous.order || this.props.index !== previous.index)
    )
      this.finishDrag(false);
    if (this.props.show && previous.data !== this.props.data && this.state.filterText)
      this.onSubmitEditing();
  }
  componentWillUnmount() {
    this.sub?.remove();
  }
  render() {
    const props = this.props;
    const {songItem} = props;
    const state = this.state;
    const {filterList, filterText} = state;
    if (!songItem || !props.show) {
      return null;
    }
    const currentId = entryId(songItem);
    const searching = filterText.length > 0;
    const visibleTracks = searching
      ? filterList.filter((track) => entryId(track) !== currentId)
      : this.upcomingTracks(currentId);
    const priorityIds = new Set(props.priority);
    const priority = searching ? [] : props.data.filter((track) => priorityIds.has(entryId(track)));
    priority.sort((a, b) => props.order.indexOf(entryId(a)) - props.order.indexOf(entryId(b)));
    const sections = priority.length ? [priority, visibleTracks] : [visibleTracks];
    return (
      <ReactNative.View style={E.container}>
        <ReactNative.View style={E.btnsBar}>{this.renderTools()}</ReactNative.View>
        {state.mode === x.history && props.history && props.playHistory ? (
          <HistoryList history={props.history} play={props.playHistory} />
        ) : (
          <>
            <FadingEdge>
              <reactNativeLargelist.LargeList
                key={currentId}
                data={sections.map((items) => ({items}))}
                heightForIndexPath={() => ROW_HEIGHT}
                scrollEnabled={!state.dragging}
                renderIndexPath={({section, row}) =>
                  this.renderItem(sections[section][row], row, sections[section])
                }
                renderSection={(section) => (
                  <ReactNative.View style={E.editRow}>
                    <Text accessibilityRole="header" style={E.nextLabel}>
                      {searching
                        ? '搜索结果'
                        : section === 0 && priority.length
                          ? '接下来 · 插播'
                          : props.contextTitle
                            ? '继续播放自 · ' + props.contextTitle
                            : '接下来'}
                    </Text>
                    {section === 0 && priority.length > 0 && (
                      <QueueButton label="清空" onPress={() => props.onClearUpcoming?.()} />
                    )}
                  </ReactNative.View>
                )}
                keyboardShouldPersistTaps="handled"
                renderEmpty={() => (
                  <Text style={E.empty}>{searching ? '无匹配歌曲' : '没有其他曲目'}</Text>
                )}
              />
            </FadingEdge>
          </>
        )}
      </ReactNative.View>
    );
  }
}

function HistoryList({history, play}: {history: ListeningHistory; play(track: Track): void}) {
  const entries = React.useSyncExternalStore(
    React.useCallback(
      (listener) => {
        const dispose = history.subscribe(listener);
        return () => {
          void dispose();
        };
      },
      [history],
    ),
    React.useCallback(() => history.snapshot(), [history]),
  );
  return (
    <>
      <Text accessibilityRole="header" style={E.nextLabel}>
        历史记录
      </Text>
      <ReactNative.FlatList
        data={entries}
        keyboardShouldPersistTaps="handled"
        keyExtractor={({track}) => JSON.stringify([track.ref.sourceId, track.ref.trackId])}
        ListEmptyComponent={<Text style={E.empty}>暂无播放记录</Text>}
        renderItem={({item: {track}}) => (
          <ReactNative.Pressable
            accessibilityRole="button"
            onPress={() => play(track)}
            style={[E.editRow, {height: ROW_HEIGHT, gap: 10}]}
          >
            <Artwork uri={track.artwork} style={E.editCover} />
            <ReactNative.View style={{flex: 1}}>
              <Text style={E.trackTitle} numberOfLines={1}>
                {track.title}
              </Text>
              <Text style={E.subtitle} numberOfLines={1}>
                {track.artists.join('、')}
              </Text>
            </ReactNative.View>
          </ReactNative.Pressable>
        )}
      />
    </>
  );
}

function QueueButton({
  label,
  onPress,
  icon,
  disabled,
  selected,
}: {
  label: string;
  onPress(): void;
  icon?: string;
  disabled?: boolean;
  selected?: boolean;
}) {
  return (
    <ReactNative.Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled, selected}}
      disabled={disabled}
      onPress={onPress}
      style={({pressed}) => [
        E.queueButton,
        selected && E.target,
        (pressed || disabled) && E.dimmed,
      ]}
    >
      {icon ? (
        <components.Icon name={icon} size={21} color="#fff" />
      ) : (
        <Text style={E.buttonLabel}>{label}</Text>
      )}
    </ReactNative.Pressable>
  );
}

const E = ReactNative.StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    paddingBottom: 4,
    overflow: 'hidden',
  },
  editRow: {flex: 1, paddingLeft: 16, paddingRight: 8, flexDirection: 'row', alignItems: 'center'},
  editCover: {width: 40, height: 40, borderRadius: 6},
  editTitle: {flex: 1, paddingLeft: 10, color: '#fff', fontSize: 15},
  track: {flex: 1, flexDirection: 'row', height: '100%', alignItems: 'center', gap: 10},
  trackTitle: {color: '#fff', fontSize: 16, fontWeight: '600'},
  subtitle: {color: '#e8e5e9', fontSize: 13},
  target: {backgroundColor: 'rgba(255,255,255,0.24)', borderRadius: 8},
  queueButton: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {fontSize: 14, fontWeight: '600', color: '#fff'},
  dimmed: {opacity: 0.4},
  nextLabel: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    fontSize: 15,
    color: '#fff',
    fontWeight: '700',
  },
  empty: {paddingHorizontal: 20, paddingVertical: 12, color: '#e8e5e9'},
  btnsBar: {
    height: 48,
    justifyContent: 'space-between',
    alignItems: 'center',
    flexDirection: 'row',
    paddingHorizontal: 15,
    marginBottom: 4,
  },
  textInput: {
    color: '#fff',
    height: '100%',
    flex: 1,
    fontSize: 16,
  },
});
export default NowPlayingModal;
