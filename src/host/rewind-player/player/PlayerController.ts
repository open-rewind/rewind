import React from 'react';
import {AccessibilityInfo, AppState} from 'react-native';
import type {AppStateStatus} from 'react-native';
import type {Dispose, PlaybackSnapshot, QueueSnapshot} from '@openrewind/music';
import {fromTrack, getPlayerQueue} from '../../shared/catalog-ui/services/cordisTracks';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import {toast} from '../../shared/rewind-ui/native/toast';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import timer from './timer';
import shutdown from '../../shared/rewind-ui/native/shutdown';
import locales from '../../shared/rewind-ui/locales';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import TrackResources from './TrackResources';
import {LyriconOutput} from './lyricon';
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
import {adjacentEntry} from '../../queue';

function playbackFailure(playback: PlaybackSnapshot) {
  if (playback.status !== 'error' && playback.status !== 'unavailable') return;
  if (playback.restriction === 'authorization') return '未获播放授权';
  if (playback.restriction === 'preview') return '仅提供试听';
  if (playback.restriction === 'source-disabled') return '音源已停用';
  if (playback.missingBackendFor === 'media.midi') return '需要 MIDI 播放后端';
  if (playback.missingBackendFor) return '缺少播放后端';
  if (playback.status === 'error' && playback.backendId === 'org.openrewind.midi-engine')
    return 'MIDI 播放失败，请检查独立引擎应用';
  if (playback.status === 'error' && playback.backendId === 'org.openrewind.apple-music')
    return playback.error?.includes('Apple Music')
      ? playback.error
      : locales.APPLE_MUSIC_UNAVAILABLE;
  if (playback.error?.includes('后端')) return '播放后端不可用';
  if (/Network|网络/.test(playback.error ?? '')) return '网络连接失败';
  return '播放失败';
}

export default class PlayerController extends React.PureComponent<PlayerProps, PlayerState> {
  static contextType = ReducedMotionContext;
  context = false;
  private selectedId?: string | null;
  private readonly lyricon = new LyriconOutput();
  private currentLyrics: PlayerProps['lyric'] = null;
  private syncLyricon = () => {
    this.lyricon
      .sync(
        this.props.settings.lyricon,
        this.selectedId,
        this.services.playback.snapshot(),
        this.currentLyrics,
        this.state.showTrans,
      )
      ?.catch((error) => {
        if (this.mounted) toast(errorMessage(error));
      });
  };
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
    setLyric: (lyric, translated, sourceId, lyricNotice) => {
      this.currentLyrics = lyric;
      this.syncLyricon();
      this.setState({lyricNotice});
      this.props.setLyric(lyric, translated, sourceId);
    },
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
    duration: 0,
    expanded: false,
    shuffle: false,
    repeat: 'all',
    showLyric: false,
    loadState: 'loading',
    showTrans: true,
    previousIndex: -1,
    nextIndex: -1,
    isFM: false,
    lyricFontSize: defaultLyricFontSize,
    isBackground: false,
  };
  protected run(action: () => void | Promise<void>) {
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
    this.subscriptions = [
      emitter.addListener(names.LyricFontSizeChanged, (lyricFontSize) =>
        this.setState({lyricFontSize}),
      ),
      AppState.addEventListener('change', this.handleAppStateChange),
      subscribePlaybackEvent('HidePlayer', (event) => this.setState({hidePlayer: !!event?.hide})),
      subscribePlaybackEvent('PlayerClose', () => {
        if (this.state.expanded) this.presentation.close();
        else this.props.setDisplayNowPlaying(false);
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
  reloadLyrics = (manual?: 'online' | 'lrclib') => {
    const queue = this.services.queue.snapshot();
    const current = queue.entries.find((item) => item.entryId === queue.currentId);
    if (!current) return;
    const song = fromTrack(current.track);
    const info = extractFullInfo(song);
    this.setState({lyricNotice: undefined});
    this.currentLyrics = null;
    this.props.setLyric(null, false);
    void this.resources.loadLyrics(
      info.api,
      info,
      song,
      !!manual || this.props.settings.matchDeviceLyrics,
      manual === 'lrclib' ? manual : undefined,
    );
  };
  componentDidUpdate(previous: PlayerProps, previousState: PlayerState) {
    if (
      previous.settings.lyricon !== this.props.settings.lyricon ||
      previousState.showTrans !== this.state.showTrans
    )
      this.syncLyricon();
    if (
      previous.settings.matchDeviceLyrics !== this.props.settings.matchDeviceLyrics &&
      this.services.playback.snapshot().entry?.track.ref.sourceId === 'org.openrewind.local'
    )
      this.reloadLyrics();
    if (previous.settings.playWithOthers !== this.props.settings.playWithOthers)
      AudioControls.setHandleAudioFocus(!this.props.settings.playWithOthers);
  }
  componentWillUnmount() {
    this.mounted = false;
    this.lyricon.stop();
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
      this.presentation.cancelScrub();
      this.selectedId = queue.currentId;
      this.playbackRequest++;
      if (!entry) {
        this.currentLyrics = null;
        this.resources.cancelLyrics();
        this.props.setLyric(null, false);
        this.presentation.reset();
      } else this.reloadLyrics();
    }
    this.syncLyricon();
    const position = playback.entry?.entryId === entry?.entryId ? playback.positionMs / 1000 : 0;
    this.presentation.syncPosition(position);
    const failed = playback.status === 'error' || playback.status === 'unavailable';
    const playbackError = playbackFailure(playback);
    let previousIndex: number | undefined;
    let nextIndex: number | undefined;
    if (this.orderedQueue !== queue) {
      this.orderedQueue = queue;
      const previousId = adjacentEntry(queue, -1);
      const nextId = adjacentEntry(queue, 1);
      previousIndex = queue.entries.findIndex(({entryId}) => entryId === previousId);
      nextIndex = queue.entries.findIndex(({entryId}) => entryId === nextId);
    }
    this.setState((state) => ({
      ...state,
      playState: playback.status === 'playing' ? 'playing' : 'paused',
      loadState: failed ? 'failed' : playback.status === 'loading' ? 'loading' : 'ready',
      playbackError,
      missingBackendFor: playback.missingBackendFor,
      sleepAtEnd: playback.sleepAtEnd,
      restriction: playback.restriction,
      quality: playback.quality,
      backendId: playback.backendId,
      offline: playback.offline,
      duration: (playback.durationMs ?? entry?.track.durationMs ?? 0) / 1000,
      shuffle: queue.shuffle,
      repeat: queue.repeat,
      previousIndex: previousIndex ?? state.previousIndex,
      nextIndex: nextIndex ?? state.nextIndex,
      isFM: !!entry?.track.catalogTrack?.isFM,
      ...(changed
        ? {
            queueFeedback: undefined,
            commentCount: undefined,
            overlay: undefined,
            url: entry
              ? extractFullInfo(fromTrack(entry.track), state.expanded ? 'big' : 'small').img
              : '',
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
    this.setState({sleepUntil: undefined});
    this.services.playback.setSleepAtEnd(minutes === -1);
    if (minutes <= 0) return;
    if (!this.services.queue.snapshot().currentId) return toast(locales.NOT_PLAYED);

    this.setState({sleepUntil: Date.now() + minutes * 60000});
    this.closeTimer = timer.setTimeout(() => {
      this.closeTimer = null;
      this.setState({sleepUntil: undefined});
      this.pauseSound();
    }, minutes * 60000);
  };
}
