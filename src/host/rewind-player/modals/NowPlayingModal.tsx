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
import * as components from '../../shared/rewind-ui/components/index';
import parseArtist from '../../shared/rewind-ui/utils/parseArtist';
import icons from '../../shared/rewind-ui/theme/icons';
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
import QueueDrag from './QueueDrag';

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
  chooseMusic?(): void;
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
            <QueueButton label="搜索队列" icon="magnify" onPress={() => this.onMode(x.filtering)} />
            <QueueButton
              label="编辑"
              icon="playlist-music"
              onPress={() => this.onMode(x.deleting)}
            />
            {this.props.history && (
              <QueueButton label="历史记录" icon="history" onPress={() => this.onMode(x.history)} />
            )}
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
    ReactNative.Alert.alert('清空播放队列？', '当前播放也会停止。', [
      {text: '取消', style: 'cancel'},
      {
        text: '清空',
        style: 'destructive',
        onPress: () => {
          clearQueue();
          this.forceClose();
        },
      },
    ]);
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
  renderItem = (item: TrackFields, index: number, rows: readonly TrackFields[], mixed: boolean) => {
    const o = b.extractFullInfo(item);
    const i = this.getSongRowExtra(item, index);
    const api = getApi(item);
    const source = mixed && item.sourceRef && this.props.getSourceName?.(item.sourceRef.sourceId);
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
            iconOnly
            icon="arrow-up"
            label={'上移 ' + title}
            disabled={index === 0}
            onPress={() => void moveUpcoming(id, 'earlier')}
          />
          <QueueButton
            iconOnly
            icon="arrow-down"
            label={'下移 ' + title}
            disabled={index === rows.length - 1}
            onPress={() => void moveUpcoming(id, 'later')}
          />
          <QueueButton
            iconOnly
            icon={icons.WINDOW_CLOSE}
            label={'移出队列 ' + title}
            onPress={i.deleteBtn}
          />
        </ReactNative.View>
      );
    }
    const id = entryId(item);
    const row = (
      <ReactNative.View style={E.editRow}>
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
      </ReactNative.View>
    );
    if (this.state.mode !== x.normal) return row;
    return (
      <QueueDrag
        title={o.song ?? ''}
        height={ROW_HEIGHT}
        before={index}
        after={rows.length - index - 1}
        start={() => this.beginDrag(id, 0, index, rows)}
        finish={(commit, offset) => this.finishDrag(commit, offset)}
        move={(direction) => void moveUpcoming(id, direction)}
        remove={() => this.deleteFromQueue(item, index)}
      >
        {row}
      </QueueDrag>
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
    const sections = [
      {key: 'priority', data: priority},
      {key: 'context', data: visibleTracks},
    ].filter((section) => section.data.length);
    const mixed = new Set(props.data.map((track) => track.sourceRef?.sourceId)).size > 1;
    return (
      <ReactNative.View style={E.container}>
        <ReactNative.View style={E.btnsBar}>{this.renderTools()}</ReactNative.View>
        {state.mode === x.history && props.history && props.playHistory ? (
          <HistoryList
            history={props.history}
            play={props.playHistory}
            getSourceName={props.getSourceName}
          />
        ) : (
          <>
            <FadingEdge>
              <ReactNative.SectionList
                key={currentId}
                sections={sections}
                windowSize={5}
                removeClippedSubviews={false}
                keyExtractor={entryId}
                stickySectionHeadersEnabled={false}
                scrollEnabled={!state.dragging}
                renderItem={({section, index, item}) =>
                  this.renderItem(item, index, section.data, mixed)
                }
                renderSectionHeader={({section}) => (
                  <ReactNative.View style={E.sectionHeader}>
                    <Text
                      accessibilityRole="header"
                      numberOfLines={1}
                      style={[E.nextLabel, E.sectionTitle]}
                    >
                      {searching
                        ? '搜索结果'
                        : section.key === 'priority'
                          ? '插播'
                          : props.contextTitle
                            ? '接下来 · ' + props.contextTitle
                            : '接下来'}
                    </Text>
                    {section.key === 'priority' && (
                      <QueueButton label="清空" onPress={() => props.onClearUpcoming?.()} />
                    )}
                  </ReactNative.View>
                )}
                keyboardShouldPersistTaps="handled"
                ListEmptyComponent={() => (
                  <ReactNative.View style={{alignItems: 'center'}}>
                    <Text style={E.empty}>{searching ? '无匹配歌曲' : '没有待播歌曲'}</Text>
                    {!searching && this.props.chooseMusic && (
                      <QueueButton label="去选歌" icon="magnify" onPress={this.props.chooseMusic} />
                    )}
                  </ReactNative.View>
                )}
              />
            </FadingEdge>
          </>
        )}
      </ReactNative.View>
    );
  }
}

function HistoryList({
  history,
  play,
  getSourceName,
}: {
  history: ListeningHistory;
  play(track: Track): void;
  getSourceName?(sourceId: string): string | undefined;
}) {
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
  const mixed = new Set(entries.map(({track}) => track.ref.sourceId)).size > 1;
  return (
    <>
      <Text accessibilityRole="header" style={E.nextLabel}>
        历史记录
      </Text>
      <ReactNative.FlatList
        data={entries}
        windowSize={5}
        removeClippedSubviews={false}
        keyboardShouldPersistTaps="handled"
        keyExtractor={({track}) => JSON.stringify([track.ref.sourceId, track.ref.trackId])}
        ListEmptyComponent={<Text style={E.empty}>暂无播放记录</Text>}
        renderItem={({item: {track}}) => {
          const source = mixed ? getSourceName?.(track.ref.sourceId) : undefined;
          return (
            <ReactNative.Pressable
              accessibilityRole="button"
              onPress={() => play(track)}
              style={[E.editRow, {gap: 10}]}
            >
              <Artwork uri={track.artwork} style={E.editCover} />
              <ReactNative.View style={{flex: 1}}>
                <Text style={E.trackTitle} numberOfLines={1}>
                  {track.title}
                </Text>
                <Text style={E.subtitle} numberOfLines={1}>
                  {[track.artists.join(' / '), source].filter(Boolean).join(' · ')}
                </Text>
              </ReactNative.View>
            </ReactNative.Pressable>
          );
        }}
      />
    </>
  );
}

function QueueButton({
  label,
  onPress,
  icon,
  disabled,
  iconOnly,
}: {
  label: string;
  onPress(): void;
  icon?: string;
  disabled?: boolean;
  iconOnly?: boolean;
}) {
  return (
    <ReactNative.Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{disabled}}
      disabled={disabled}
      onPress={onPress}
      style={({pressed}) => [
        E.queueButton,
        iconOnly && E.rowButton,
        (pressed || disabled) && E.dimmed,
      ]}
    >
      {icon && <components.Icon name={icon} size={iconOnly ? 22 : 17} color="#fff" />}
      {!iconOnly && (
        <Text style={E.buttonLabel} numberOfLines={1}>
          {label}
        </Text>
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
  editRow: {
    height: ROW_HEIGHT,
    paddingLeft: 16,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  editCover: {width: 40, height: 40, borderRadius: 6},
  editTitle: {flex: 1, paddingLeft: 10, color: '#fff', fontSize: 15},
  track: {flex: 1, flexDirection: 'row', height: '100%', alignItems: 'center', gap: 10},
  trackTitle: {color: '#fff', fontSize: 16, fontWeight: '600'},
  subtitle: {color: '#e8e5e9', fontSize: 13},
  rowButton: {width: 48, backgroundColor: 'transparent'},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 16,
    paddingRight: 16,
    gap: 8,
  },
  sectionTitle: {flex: 1, paddingHorizontal: 0},
  queueButton: {
    flexShrink: 1,
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: 999,
    flexDirection: 'row',
    gap: 5,
    backgroundColor: '#ffffff17',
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
