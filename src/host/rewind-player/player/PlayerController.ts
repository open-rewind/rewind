import React from 'react';
import {AccessibilityInfo, AppState} from 'react-native';
import type {AppStateStatus} from 'react-native';
import type {Dispose, QueueSnapshot} from '@openrewind/music';
import {fromTrack, getPlayerQueue} from '../../shared/catalog-ui/services/cordisTracks';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import {toast} from '../../shared/rewind-ui/native/toast';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import timer from './timer';
import shutdown from '../../shared/rewind-ui/native/shutdown';
import locales from '../../shared/rewind-ui/locales';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import TrackResources from './TrackResources';
import PlayerPresentation from './PlayerPresentation';
import lyricPreferences from './lyricPreferences';
import {subscribePlaybackEvent} from '../../shared/rewind-ui/player/commands';
import type {PlayerProps, PlayerState} from '../../shared/rewind-ui/player/types';
import type {Subscription} from '../../shared/rewind-ui/events/Emitter';
import AudioControls from '../../shared/rewind-ui/native/audioPlayer';
import {storage} from '../../shared/rewind-ui/storage';
import keys from '../../shared/rewind-ui/storage/keys';
import names from '../../shared/rewind-ui/events/names';
import {emitter} from '../../shared/rewind-ui/events';
import {defaultLyricFontSize} from '../../shared/rewind-ui/settings/preferences';
import notification from '../../shared/rewind-ui/settings/notification';

export default class PlayerController extends React.PureComponent<PlayerProps, PlayerState> {
  static contextType = ReducedMotionContext;
  context = false;
  private selectedId?: string | null;
  private orderedQueue?: QueueSnapshot;
  private readonly disposers: Dispose[] = [];
  private readonly failedEntries = new Set<string>();
  private queueFeedbackTimer?: ReturnType<typeof setTimeout>;
  mounted = false;
  playbackRequest = 0;
  closeTimer: number | null = null;
  subscriptions: Subscription[] = [];
  get services() {
    return this.props.ctx;
  }
  resources = new TrackResources({
    isCurrent: (request) => this.mounted && request === this.playbackRequest,
    setLyric: (lyric, translated) => this.props.setLyric(lyric, translated),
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
    seek: (seconds) => this.seekTo(seconds),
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
    isLike: false,
    showTrans: true,
    randomArray: [],
    isFM: false,
    lyricFontSize: defaultLyricFontSize,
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
    const libraryScope = this.services.inject(['musicLibrary'], (ctx) => {
      this.synchronize();
      return ctx.musicLibrary.subscribe(this.synchronize);
    });
    this.disposers.push(() => libraryScope.dispose());
    const watch = this.services.on('internal/service', (name) => {
      if (name === 'personalRadio' || name === 'playbackStatistics') this.forceUpdate();
    });
    this.disposers.push(() => {
      watch();
    });
    this.subscriptions = [
      emitter.addListener(names.LyricFontSizeChanged, (lyricFontSize) =>
        this.setState({lyricFontSize}),
      ),
      AppState.addEventListener('change', this.handleAppStateChange),
      subscribePlaybackEvent('HidePlayer', (event) => this.setState({hidePlayer: !!event?.hide})),
      subscribePlaybackEvent('PlayerClose', () => {
        this.props.setDisplayNowPlaying(false);
        if (this.state.expanded) this.presentation.close();
      }),
      subscribePlaybackEvent('Player', (command) => {
        if (command.type !== 'clearPlayingList') this.failedEntries.clear();
      }),
      subscribePlaybackEvent('CloseTimerEvent', this.setCloseTimer),
      subscribePlaybackEvent('QueueInserted', this.showQueueFeedback),
    ];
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
    clearTimeout(this.queueFeedbackTimer);
    this.presentation.dispose();
  }
  synchronize = () => {
    if (!this.mounted) return;
    const queue = this.services.queue.snapshot();
    const playback = this.services.playback.snapshot();
    const currentIndex = getPlayerQueue(this.services).playingIndex;
    const entry = currentIndex == null ? undefined : queue.entries[currentIndex];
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
        void this.resources.loadLyrics(info.api, info, song);
      }
    }
    const position = playback.positionMs / 1000;
    const failed = playback.status === 'error' || playback.status === 'unavailable';
    const playbackError = failed
      ? playback.error === 'Source error'
        ? '音频加载失败'
        : playback.error?.replace(/Network Error|Network request failed/g, '网络连接失败') ||
          '播放失败'
      : undefined;
    let randomArray: number[] | undefined;
    if (this.orderedQueue !== queue) {
      this.orderedQueue = queue;
      const indices = new Map(queue.entries.map(({entryId}, index) => [entryId, index]));
      randomArray = queue.order.map((id) => indices.get(id)!);
    }
    this.setState((state) => ({
      ...state,
      playState: playback.status === 'playing' ? 'playing' : 'paused',
      loadState: failed ? 'failed' : playback.status === 'loading' ? 'loading' : 'ready',
      playbackError,
      currentTime: this.presentation.sliding ? this.state.currentTime : position,
      duration: (playback.durationMs ?? entry?.track.durationMs ?? 0) / 1000,
      playMode: queue.mode,
      randomArray: randomArray ?? state.randomArray,
      isFM: !!entry?.track.catalogTrack?.isFM,
      isLike: !!(entry && this.services.get('musicLibrary')?.entry(entry.track.ref)?.liked),
      ...(changed
        ? {
            url: entry
              ? extractFullInfo(fromTrack(entry.track), state.expanded ? 'big' : 'small').img
              : '',
            likePending: false,
            ...(entry ? {} : {expanded: false, showLyric: false}),
          }
        : {}),
    }));
    if (playback.status === 'playing') this.failedEntries.clear();
    if (
      failed &&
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
  playSound = () => this.run(() => this.services.playback.play());
  pauseSound = () => this.run(() => this.services.playback.pause());
  private showQueueFeedback = (title: string) => {
    const queueFeedback = `下一首 · ${title}`;
    this.setState({queueFeedback});
    AccessibilityInfo.announceForAccessibility(queueFeedback);
    clearTimeout(this.queueFeedbackTimer);
    this.queueFeedbackTimer = setTimeout(() => this.setState({queueFeedback: undefined}), 3000);
  };
  seekTo = (seconds: number) => this.run(() => this.services.playback.seek(seconds * 1000));
  togglePlay = () => (this.state.playState === 'playing' ? this.pauseSound() : this.playSound());
  changeSong = (direction: 'pre' | 'next') => {
    const queue = this.services.queue.snapshot();
    const radio = this.services.get('personalRadio');
    if (
      direction === 'next' &&
      radio &&
      this.state.isFM &&
      queue.entries.at(-1)?.entryId === queue.currentId
    )
      return void radio.load();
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
