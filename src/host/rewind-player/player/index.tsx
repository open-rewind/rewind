import {showTrackDetails} from '../../shared/rewind-ui/modals/commands';
import type {TrackDetails} from '../../shared/rewind-ui/modals/types';
import stopTimer from '../../shared/rewind-ui/utils/stopTimer';
import {toast} from '../../shared/rewind-ui/native/toast';
import {getLyricIndex} from './lyricPosition';
import React from 'react';
import PlayerSheet from './PlayerSheet';
import {MenuProvider, type MenuContext} from 'react-native-popup-menu';
import PlayerView, {MiniPlayerView} from './PlayerView';
import PlayerController from './PlayerController';
import {onReturnFromComment} from './PlayerPresentation';
import {isActiveQueue} from '../../shared/rewind-ui/player/types';
import {getPlayerQueue, toTrack} from '../../shared/catalog-ui/services/cordisTracks';
import FavoriteControl from '../../rewind-library/FavoriteControl';
import {openTrackArtist, trackArtists, trackArtistSource} from '../modals/trackCapabilities';

export default class Player extends PlayerController {
  private stopWatchingComment?: () => void;
  private readonly modalMenu = React.createRef<
    React.ComponentRef<typeof MenuProvider> &
      Pick<MenuContext['menuActions'], 'isMenuOpen' | 'closeMenu'>
  >();

  private onRequestClose = () => {
    const menu = this.modalMenu.current;
    if (menu?.isMenuOpen()) {
      void menu.closeMenu();
      return;
    }
    if (this.props.displayNowPlaying) this.props.onQueueBack();
    else this.presentation.onBackPress();
  };

  onDetail = () => {
    const {api, songItem: song, playingIndex: index} = this.activeQueue;
    const track = toTrack(song, api);
    const statistics = this.services.get('playbackStatistics');
    showTrackDetails({
      api,
      song,
      index,
      player: {
        openComments: () => this.openComments({api, song}),
        openTimer: () => void stopTimer.open(),
        recordPlay:
          this.props.settings.recordPlayCount && statistics?.sourceId === track.ref.sourceId
            ? () => void statistics.record(track).catch(this.services.rewindUi.reportError)
            : undefined,
      },
    });
  };
  onNowPlaying = () => {
    const reopening = !this.state.expanded || !!this.state.commentPageKey;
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
  openPlayer = () => {
    if (this.state.commentPageKey) {
      this.stopWatchingComment?.();
      this.stopWatchingComment = undefined;
      this.setState({commentPageKey: undefined});
    }
    this.presentation.open();
  };
  openComments = (params: Pick<TrackDetails, 'api' | 'song'>) => {
    const ui = this.services.ui;
    const page = ui
      .pages()
      .find(({route}) => route?.name === 'CommentPage' && route.accepts(params));
    if (!page) return toast('当前音源未提供评论');
    ui.navigate(page.id, params);
    const instance = ui.stack().at(-1);
    if (!instance) return;
    this.props.setDisplayNowPlaying(false);
    this.setState({commentPageKey: instance.key});
    this.stopWatchingComment?.();
    this.stopWatchingComment = onReturnFromComment(ui, instance.key, () => {
      this.stopWatchingComment?.();
      this.stopWatchingComment = undefined;
      this.setState({commentPageKey: undefined});
    });
  };

  componentWillUnmount() {
    this.stopWatchingComment?.();
    super.componentWillUnmount();
  }
  actions = {
    changeSong: this.changeSong,
    open: this.openPlayer,
    close: this.closePlayer,
    detail: this.onDetail,
    togglePlay: this.togglePlay,
    showQueue: this.onNowPlaying,
    toggleLyric: this.toggleLyrics,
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
  };

  render() {
    const {expanded, hidePlayer, commentPageKey} = this.state;
    const fullscreen = expanded && !commentPageKey;
    if (hidePlayer || !isActiveQueue(getPlayerQueue(this.services))) return null;
    const {
      bottomInset = 0,
      showMiniPlayer = true,
      tracks,
      songItemInfo,
      playingIndex,
      lyric,
      hasTrans,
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
    const commentParams = {api, song};
    const hasComments = this.services.ui
      .pages()
      .some(({route}) => route?.name === 'CommentPage' && route.accepts(commentParams));
    return (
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
            playback={this.state}
            queue={queue}
            actions={this.actions}
            restoreFocus={active && !commentPageKey}
          />
        )}
      >
        {(progress, drag) => (
          <MenuProvider ref={this.modalMenu} skipInstanceCheck>
            <PlayerView
              playback={this.state}
              queue={queue}
              actions={this.actions}
              highContrast={this.props.settings.increasePlayerContrast}
              expanded={fullscreen}
              keyboardVisible={!showMiniPlayer}
              favoriteControl={
                fullscreen && (
                  <FavoriteControl
                    ctx={this.services}
                    track={this.services.queue.snapshot().entries[playingIndex].track}
                    player
                  />
                )
              }
              queueOpen={this.props.displayNowPlaying}
              queueView={this.props.queueView}
              onArtist={onArtist}
              onComments={hasComments ? () => this.openComments(commentParams) : undefined}
              progress={progress}
              drag={drag}
              lyricProgress={this.presentation.lyricProgress}
              lyric={lyric}
              hasTrans={hasTrans}
            />
          </MenuProvider>
        )}
      </PlayerSheet>
    );
  }
}
