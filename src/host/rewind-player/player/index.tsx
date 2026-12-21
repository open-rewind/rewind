import {showTrackDetails} from '../../shared/rewind-ui/modals/commands';
import type {Track, TrackRef} from '@openrewind/music';
import {FloatingSheet} from '@openrewind/core/ui';
import {toast} from '../../shared/rewind-ui/native/toast';
import {getLyricIndex} from './lyricPosition';
import PlayerSheet from './PlayerSheet';
import PlayerView, {MiniPlayerView} from './PlayerView';
import PlayerController from './PlayerController';
import {isActiveQueue} from '../../shared/rewind-ui/player/types';
import {getPlayerQueue, toTrack} from '../../shared/catalog-ui/services/cordisTracks';
import FavoriteControl from '../../rewind-library/FavoriteControl';
import {openTrackArtist, trackArtists, trackArtistSource} from '../modals/trackCapabilities';
import SourceSwitchSheet from '../modals/SourceSwitchSheet';
import CommentPage from '../../shared/catalog-ui/CommentPage';
import PlayerTimer from '../modals/PlayerTimer';

export default class Player extends PlayerController {
  private onRequestClose = () => {
    if (this.props.displayNowPlaying) this.props.onQueueBack();
    else this.presentation.onBackPress();
  };

  readLyrics(ref: TrackRef) {
    const {songItem, lyric} = this.props;
    const current = songItem?.sourceRef;
    if (
      !current ||
      current.sourceId !== ref.sourceId ||
      current.trackId !== ref.trackId ||
      songItem.queueEntryId !== this.services.queue.snapshot().currentId ||
      this.state.lyricNotice
    )
      return;
    return {rows: lyric ?? undefined, seconds: this.presentation.position.snapshot()};
  }

  onDetail = (shareLyricIndex?: number) => {
    const {api, songItem: song, playingIndex: index} = this.activeQueue;
    const track = toTrack(song, api);
    const statistics = this.services.get('playbackStatistics');
    showTrackDetails({
      api,
      song,
      index,
      shareLyricIndex,
      player: {
        openComments: () => this.openComments(track),
        openTimer: () => this.setState({overlay: 'timer'}),
        recordPlay:
          this.props.settings.recordPlayCount && statistics?.sourceId === track.ref.sourceId
            ? () => void statistics.record(track).catch(this.services.rewindUi.reportError)
            : undefined,
      },
    });
  };
  onNowPlaying = () => {
    const reopening = !this.state.expanded;
    if (reopening) this.openPlayer();
    this.props.setDisplayNowPlaying(reopening || !this.props.displayNowPlaying);
  };
  closePlayer = () => {
    this.presentation.close();
  };
  onPlayerDismissed = () => {
    if (this.state.expanded) return;
    if (this.props.displayNowPlaying) this.props.setDisplayNowPlaying(false);
    this.presentation.onDismissed();
  };
  toggleLyrics = () => {
    if (this.props.displayNowPlaying) {
      this.props.setDisplayNowPlaying(false);
      if (this.state.showLyric) return;
    }
    this.presentation.toggleLyric();
  };
  openPlayer = () => this.presentation.open();
  openComments = (track: Track) => {
    if (!this.services.sources.get(track.ref.sourceId)?.comments)
      return toast('当前音源未提供评论');
    this.setState({overlay: 'comments'});
  };
  private closeOverlay = () => this.setState({overlay: undefined});
  actions = {
    changeSong: this.changeSong,
    open: this.openPlayer,
    close: this.closePlayer,
    detail: () => this.onDetail(),
    shareLyric: (index: number) => this.onDetail(index),
    manageBackends: () => {
      this.services.ui.navigate('plugins', {tab: 'backends'});
      this.closePlayer();
    },
    switchSource: () => this.setState({overlay: 'switch'}),

    toggleShuffle: () => this.services.queue.setShuffle(!this.state.shuffle),
    cycleRepeat: () =>
      this.services.queue.setRepeat(
        this.state.repeat === 'off' ? 'all' : this.state.repeat === 'all' ? 'one' : 'off',
      ),
    openTimer: () => this.setState({overlay: 'timer'}),
    togglePlay: this.togglePlay,
    showQueue: this.onNowPlaying,
    toggleLyric: this.toggleLyrics,
    loadLyrics: (provider?: 'lrclib') => this.reloadLyrics(provider ?? 'online'),
    seek: this.seekTo,
    toggleTranslation: this.presentation.toggleTranslation,
    changeFontSize: this.presentation.changeFontSize,
    getLyricIndex,
    slidingStart: (entryId?: string) => {
      if (this.services.queue.snapshot().currentId === entryId) this.presentation.slidingStart();
    },
    slidingEnd: (seconds: number, entryId?: string) => {
      if (this.services.queue.snapshot().currentId === entryId)
        this.presentation.slidingEnd(seconds);
    },
    slidingPreview: (seconds: number, entryId?: string) => {
      if (this.services.queue.snapshot().currentId === entryId)
        this.presentation.slidingPreview(seconds);
    },
    slidingCancel: (entryId?: string) => {
      if (this.services.queue.snapshot().currentId === entryId) this.presentation.slidingCancel();
    },
  };

  render() {
    const {expanded: fullscreen, hidePlayer, overlay} = this.state;
    if (hidePlayer || !isActiveQueue(getPlayerQueue(this.services))) return null;
    const {
      bottomInset = 0,
      showMiniPlayer = true,
      tracks,
      songItemInfo,
      playingIndex,
      lyric,
      hasTrans,
      lyricSourceId,
    } = this.activeQueue;
    const queue = {tracks, songItemInfo, playingIndex};
    const {api, songItem: song} = this.activeQueue;
    const artistSource = trackArtistSource(this.services, song, api);
    const artists = trackArtists(song, api, artistSource);
    const onArtist = artists.length
      ? () => {
          if (artists.length > 1) showTrackDetails({song, api, artistPicker: true});
          else if (openTrackArtist(this.services, artists[0], song, api, artistSource))
            this.closePlayer();
        }
      : undefined;
    const {track, inserted} = this.services.queue.snapshot().entries[playingIndex];
    const source = this.services.sources.get(track.ref.sourceId);

    const canSwitch =
      !this.state.missingBackendFor &&
      this.state.backendId !== 'org.openrewind.midi-engine' &&
      !!this.services.get('crossSource') &&
      this.services.sources.list().some(({id}) => id !== track.ref.sourceId);
    const {quality, offline, backendId} = this.state;
    const backend = backendId && this.services.backends.get(backendId);
    const provenance = [
      source?.name ?? track.ref.sourceId,
      this.state.restriction
        ? '播放受限'
        : offline
          ? '已下载'
          : quality
            ? quality === 'high'
              ? '高音质'
              : '标准音质'
            : undefined,
      backend && backend.id !== 'org.openrewind.media-engine' && backend.name !== source?.name
        ? backend.name
        : undefined,
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <>
        <PlayerSheet
          expanded={fullscreen}
          showMini={showMiniPlayer}
          bottomInset={bottomInset}
          onMiniHeightChange={this.props.onMiniHeightChange}
          onExpandedChange={this.props.onExpandedChange}
          onOpen={this.openPlayer}
          onClose={this.closePlayer}
          onBack={this.onRequestClose}
          onDismissed={this.onPlayerDismissed}
          mini={(active) => (
            <MiniPlayerView
              lyric={lyric}
              playback={this.state}
              queue={queue}
              actions={this.actions}
              restoreFocus={active}
              position={this.presentation.position}
              canSwitch={canSwitch}
            />
          )}
        >
          {(progress, drag) => (
            <PlayerView
              playback={this.state}
              position={this.presentation.position}
              queue={queue}
              actions={this.actions}
              highContrast={this.props.settings.increasePlayerContrast}
              expanded={fullscreen}
              keyboardVisible={!showMiniPlayer}
              favoriteControl={
                fullscreen && <FavoriteControl ctx={this.services} track={track} player />
              }
              queueOpen={this.props.displayNowPlaying}
              queueView={this.props.queueView}
              onArtist={onArtist}
              origin={
                inserted ? '插播' : (this.services.queue.snapshot().contextTitle ?? '正在播放')
              }
              canSwitch={canSwitch}
              provenance={provenance}
              onProvenance={() => this.setState({overlay: 'provenance'})}
              matchedSource={
                lyricSourceId && lyricSourceId !== track.ref.sourceId
                  ? lyricSourceId === 'lrclib'
                    ? 'LRCLIB'
                    : this.services.sources.get(lyricSourceId)?.name
                  : undefined
              }
              progress={progress}
              drag={drag}
              lyricProgress={this.presentation.lyricProgress}
              lyric={lyric}
              hasTrans={hasTrans}
            />
          )}
        </PlayerSheet>
        {(overlay === 'switch' || overlay === 'provenance') && (
          <SourceSwitchSheet
            ctx={this.services}
            track={track}
            dark={fullscreen}
            close={this.closeOverlay}
            showQuality={overlay === 'provenance'}
          />
        )}
        {overlay === 'comments' && (
          <FloatingSheet open close={this.closeOverlay} dark>
            <CommentPage
              ctx={this.services}
              dark
              route={{key: 'player-comments', name: 'CommentPage', params: {track}}}
              navigation={{
                navigate: this.services.rewindUi.navigate,
                goBack: () => {
                  this.closeOverlay();
                  this.closePlayer();
                },
              }}
              onTotal={(commentCount) => this.setState({commentCount})}
            />
          </FloatingSheet>
        )}
        {overlay === 'timer' && (
          <PlayerTimer
            dark={fullscreen}
            close={this.closeOverlay}
            sleepUntil={this.state.sleepUntil}
            sleepAtEnd={this.state.sleepAtEnd}
            set={this.setCloseTimer}
          />
        )}
      </>
    );
  }
}
