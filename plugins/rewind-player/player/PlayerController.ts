import React from 'react';
import {AppState, BackHandler} from 'react-native';
import type {AppStateStatus} from 'react-native';
import type {Dispose} from '@openrewind/music';
import {
  fromTrack,
  getPlayerQueue,
  toTrack,
  type RewindTrack,
} from '../../shared/catalog-ui/services/cordisTracks';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import {toast} from '../../shared/rewind-ui/native/toast';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import timer from './timer';
import shutdown from '../../shared/rewind-ui/native/shutdown';
import locales from '../../shared/rewind-ui/locales';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import PersonalRadio from './PersonalRadio';
import TrackResources from './TrackResources';
import PlayerPresentation from './PlayerPresentation';
import {getMiniLyric} from './lyricPosition';
import lyricPreferences from './lyricPreferences';
import {
  subscribePlaybackCommands,
  subscribePlaybackEvent,
} from '../../shared/rewind-ui/player/commands';
import type {
  PlayerProps,
  PlayerState,
  PlaybackCommand,
  InsertCommand,
} from '../../shared/rewind-ui/player/types';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import type {Subscription} from '../../shared/rewind-ui/events/Emitter';
import AudioControls from '../../shared/rewind-ui/native/audioPlayer';
import {storage} from '../../shared/rewind-ui/storage';
import keys from '../../shared/rewind-ui/storage/keys';
import notification from '../../shared/rewind-ui/settings/notification';
import {recordPlayed} from './playbackHistory';

export default class PlayerController extends React.PureComponent<PlayerProps, PlayerState> {
  static contextType = ReducedMotionContext;
  context = false;
  private selectedId?: string | null;
  private lastError?: string;
  private readonly disposers: Dispose[] = [];
  private readonly failedEntries = new Set<string>();
  mounted = false;
  playbackRequest = 0;
  closeTimer: number | null = null;
  subscriptions: Subscription[] = [];
  get services() {
    return this.props.ctx;
  }
  queue = {
    changeMode: () => {
      const current = this.services.queue.snapshot().mode;
      this.services.queue.setMode(
        ({list: 'random', random: 'circulate', circulate: 'list'} as const)[current],
      );
    },
  };
  radio = new PersonalRadio({
    getQueue: () => getPlayerQueue(this.services),
    getRequest: () => this.playbackRequest,
    isPlayingRadio: () => this.state.isFM,
    play: (command) => this.handlePlayCommand(command),
    clearQueue: () => this.clearPlayingList(),
  });
  resources = new TrackResources({
    isCurrent: (request) => this.mounted && request === this.playbackRequest,
    setLyric: (lyric, translated) => this.props.setLyric(lyric, translated),
    setLiked: (isLike) => this.setState({isLike}),
    setArtwork: (url) => this.setState({url}),
  });
  presentation = new PlayerPresentation({
    reduceMotion: () => this.context,
    getState: () => this.state,
    getSong: () => this.activeQueue.songItem,
    update: (update, done) =>
      this.setState(
        (state) => ({...state, ...(typeof update === 'function' ? update(state) : update)}),
        done,
      ),
    togglePlay: () => this.togglePlay(),
    seek: (seconds) => this.seekTo(seconds),
    refreshTime: () => this.synchronize(),
  });
  get activeQueue() {
    const queue = getPlayerQueue(this.services);
    if (!queue.songItem || queue.api === null || queue.playingIndex === null)
      throw new Error('播放队列尚未选中歌曲');
    return {
      ...this.props,
      ...queue,
      songItem: queue.songItem,
      api: queue.api,
      playingIndex: queue.playingIndex,
    };
  }
  state: PlayerState = {
    url: '',
    playState: 'paused',
    currentTime: 0,
    duration: 0,
    expanded: false,
    playMode: 'list',
    showLyric: false,
    loadState: 'loading',
    showTool: true,
    isLike: false,
    volume: 1,
    color: '#fff',
    showSlider: false,
    showTrans: true,
    showCoverElevation: true,
    randomArray: [],
    isFM: false,
    lyricFontSize: 15,
    retriedTimes: 0,
    currentMiniLyric: '',
    lastPlayedTracksLoaded: false,
    isBackground: false,
  };
  private run(action: () => void | Promise<void>) {
    Promise.resolve()
      .then(action)
      .catch((error) => {
        if (this.mounted) toast(errorMessage(error));
      });
  }
  componentDidMount() {
    this.mounted = true;
    this.disposers.push(
      this.services.queue.subscribe(this.synchronize),
      this.services.playback.subscribe(this.synchronize),
      this.services.sources.subscribe(this.synchronize),
    );
    this.disposers.push(
      this.services.playback.onEnded(async (entry, {signal}) => {
        void recordPlayed(fromTrack(entry.track), this.props.settings.recordPlayCount);
        if (
          entry.track.catalogTrack?.isFM &&
          this.services.queue.snapshot().entries.at(-1)?.entryId === entry.entryId
        ) {
          await this.radio.load(signal);
          return true;
        }
        return false;
      }),
    );
    this.disposers.push(
      subscribePlaybackCommands({
        play: this.handlePlayCommand,
        insert: this.insert,
        remove: this.remove,
      }),
    );
    this.subscriptions = [
      BackHandler.addEventListener('hardwareBackPress', this.presentation.onBackPress),
      AppState.addEventListener('change', this.handleAppStateChange),
      subscribePlaybackEvent('HidePlayer', (event) => this.setState({hidePlayer: !!event?.hide})),
      subscribePlaybackEvent('PlayerClose', () => {
        if (this.state.expanded) this.presentation.close(true);
      }),
      subscribePlaybackEvent('FM_MODE', this.radio.toggle),
      subscribePlaybackEvent('AUDIO_NOISY', this.pauseSound),
      subscribePlaybackEvent('CloseTimerEvent', this.setCloseTimer),
    ];
    this.presentation.initialize();
    this.synchronize();
    AudioControls.setHandleAudioFocus(!this.props.settings.playWithOthers);
    storage
      .load<typeof notification.configObject>({key: keys.musicNotification})
      .then((config) => {
        if (this.mounted)
          for (const control of notification.configKeys)
            AudioControls.enableControl(control, config[control].on);
      })
      .catch((error) => {
        if (error instanceof Error && error.name === 'NotFoundError') {
          if (this.mounted)
            for (const control of notification.configKeys)
              AudioControls.enableControl(control, notification.configObject[control].on);
        } else toast('读取通知设置失败：' + errorMessage(error));
      });
    lyricPreferences
      .loadAll()
      .then((preferences) => {
        if (this.mounted) this.setState((state) => ({...state, ...preferences}));
      })
      .catch((error) => toast('读取播放设置失败：' + errorMessage(error)));
  }
  componentDidUpdate(previous: PlayerProps) {
    if (previous.settings.playWithOthers !== this.props.settings.playWithOthers)
      AudioControls.setHandleAudioFocus(!this.props.settings.playWithOthers);
  }
  componentWillUnmount() {
    this.mounted = false;
    this.playbackRequest++;
    this.resources.cancelLyrics();
    for (const dispose of this.disposers) void dispose();
    for (const subscription of this.subscriptions) subscription.remove();
    if (this.closeTimer) timer.clearTimeout(this.closeTimer);
    this.presentation.dispose();
  }
  synchronize = () => {
    if (!this.mounted) return;
    const queue = this.services.queue.snapshot();
    const playback = this.services.playback.snapshot();
    const entry = queue.entries.find(({entryId}) => entryId === queue.currentId);
    const changed = this.selectedId !== queue.currentId;
    if (changed) {
      this.selectedId = queue.currentId;
      this.playbackRequest++;
      this.resources.cancelLyrics();
      this.props.setLyric(null, false);
      if (!entry) this.presentation.reset();
      else {
        const song = fromTrack(entry.track);
        const info = extractFullInfo(song);
        if (song.api === 'netEase' || song.api === 'qqMusic' || song.api === 'local') {
          void this.resources.loadLikes(song, song.api, this.playbackRequest);
          void this.resources.loadLyrics(song.api, info, song);
        }
      }
    }
    const position = playback.positionMs / 1000;
    const indices = new Map(queue.entries.map(({entryId}, index) => [entryId, index]));
    this.setState((state) => ({
      ...state,
      playState: playback.status === 'playing' ? 'playing' : 'paused',
      loadState:
        playback.status === 'error' || playback.status === 'unavailable'
          ? 'failed'
          : playback.status === 'loading'
            ? 'loading'
            : 'ready',
      currentTime: this.presentation.sliding ? this.state.currentTime : position,
      duration: (playback.durationMs ?? entry?.track.durationMs ?? 0) / 1000,
      playMode: queue.mode,
      randomArray: queue.order.map((id) => indices.get(id)!),
      isFM: !!entry?.track.catalogTrack?.isFM,
      ...(changed
        ? {
            url: entry ? extractFullInfo(fromTrack(entry.track)).img : '',
            currentMiniLyric: '',
            likePending: false,
            isLike: false,
            ...(entry
              ? {}
              : {expanded: false, playerStyle: null, imgStyle: null, showLyric: false}),
          }
        : {}),
      ...(!this.props.settings.hideMiniLyric
        ? {
            currentMiniLyric:
              getMiniLyric(this.props.lyric, position, !this.props.settings.hideMiniLyricTrans) ??
              '',
          }
        : {}),
    }));
    if (playback.error && playback.error !== this.lastError) toast(playback.error);
    this.lastError = playback.error;
    if (playback.status === 'playing') this.failedEntries.clear();
    if (
      (playback.status === 'error' || playback.status === 'unavailable') &&
      this.props.settings.autoErrorNext &&
      entry &&
      !this.failedEntries.has(entry.entryId)
    ) {
      this.failedEntries.add(entry.entryId);
      if (this.failedEntries.size < queue.entries.length)
        this.run(async () => {
          if (this.services.queue.snapshot().currentId === entry.entryId && this.mounted)
            await this.services.playback.next();
        });
    }
  };
  handlePlayCommand = (command: PlaybackCommand) => {
    if (command.type === 'clearPlayingList') return this.clearPlayingList();
    this.run(async () => {
      if (!command.data[command.index]) throw new Error('播放指令缺少有效队列位置');
      this.failedEntries.clear();
      const selected = command.song as RewindTrack;
      const queue = this.services.queue.snapshot();
      if (
        selected.queueEntryId &&
        queue.entries.some(({entryId}) => entryId === selected.queueEntryId)
      )
        this.services.queue.select(selected.queueEntryId);
      else if (command.type === 'insert') {
        this.services.queue.insertNext([toTrack(selected, command.api)]);
        this.services.queue.next();
      } else
        this.services.queue.replace(
          command.data.map((track) => toTrack(track, command.api)),
          command.index,
        );
      this.setState({pid: command.pid});
      if (command.restore)
        await this.services.playback.prepare(
          this.services.get('history')?.checkpoint()?.positionMs ?? 0,
        );
      else await this.services.playback.play();
    });
  };
  insert = (command: InsertCommand) =>
    this.run(async () => {
      const tracks = command.type === 'array' ? command.data : [command.data];
      const wasEmpty = !this.services.queue.snapshot().entries.length;
      this.services.queue.insertNext(tracks.map((track) => toTrack(track, command.api)));
      if (wasEmpty) await this.services.playback.play();
    });
  remove = ({item, api}: {item: TrackFields; api?: Provider}) =>
    this.run(() => {
      const song = item as RewindTrack;
      const ref = toTrack(song, api).ref;
      const entry = this.services.queue
        .snapshot()
        .entries.find((entry) =>
          song.queueEntryId
            ? entry.entryId === song.queueEntryId
            : entry.track.ref.sourceId === ref.sourceId && entry.track.ref.trackId === ref.trackId,
        );
      if (entry) this.services.queue.remove(entry.entryId);
    });
  clearPlayingList = () => {
    this.services.queue.clear();
  };
  playSound = () => this.run(() => this.services.playback.play());
  pauseSound = () => this.run(() => this.services.playback.pause());
  seekTo = (seconds: number, play = true) =>
    this.run(async () => {
      await this.services.playback.seek(seconds * 1000);
      if (play) await this.services.playback.play();
    });
  togglePlay = () => (this.state.playState === 'playing' ? this.pauseSound() : this.playSound());
  changeSong = (direction: 'pre' | 'next') => {
    const queue = this.services.queue.snapshot();
    if (
      direction === 'next' &&
      this.state.isFM &&
      queue.entries.at(-1)?.entryId === queue.currentId
    )
      return void this.radio.load();
    this.run(() =>
      direction === 'next' ? this.services.playback.next() : this.services.playback.previous(),
    );
  };
  exit = () =>
    this.run(async () => {
      await this.services.get('history')?.saveProgress();
      await this.services.playback.stop();
      shutdown.fire();
    });
  handleAppStateChange = (state: AppStateStatus) => {
    if (state !== 'background' && state !== 'active') return;
    this.setState({isBackground: state === 'background'});
    if (state === 'background') this.run(() => this.services.get('history')?.saveProgress());
  };
  setCloseTimer = (minutes: number) => {
    if (this.closeTimer) timer.clearTimeout(this.closeTimer);
    this.closeTimer = null;
    if (minutes < 1) return toast(locales.COUNTDOWN_CANCELED);
    if (!this.services.queue.snapshot().currentId) return toast(locales.NOT_PLAYED);
    toast(`${minutes}分钟后停止`);
    this.closeTimer = timer.setTimeout(() => {
      this.closeTimer = null;
      this.pauseSound();
      toast(locales.PLAY_STOPPED);
    }, minutes * 60000);
  };
}
