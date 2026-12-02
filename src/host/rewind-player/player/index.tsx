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
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import {readSettings} from '../../shared/rewind-ui/settings/preferences';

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

  likeRequest: number | null = null;
  onLike = async () => {
    const request = this.playbackRequest;
    if (this.likeRequest === request) return;
    const queue = this.services.queue.snapshot();
    const track = queue.entries.find((entry) => entry.entryId === queue.currentId)?.track;
    const library = this.services.get('musicLibrary');
    if (!track || !library) return;
    this.likeRequest = request;
    this.setState({likePending: true});
    try {
      const liked = !library.entry(track.ref)?.liked;
      await library.setLiked(track, liked, (await readSettings()).addFavoritesToLibrary.on);
    } catch (error) {
      if (this.mounted && this.playbackRequest === request)
        toast('更新喜爱失败：' + errorMessage(error));
    } finally {
      if (this.likeRequest === request) this.likeRequest = null;
      if (this.mounted && this.playbackRequest === request) this.setState({likePending: false});
    }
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
    if (!this.state.expanded || this.state.commentPageKey) this.openPlayer();
    this.props.setDisplayNowPlaying(!this.props.displayNowPlaying);
  };
  closePlayer = () => {
    this.props.setDisplayNowPlaying(false);
    this.presentation.close();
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
    like: this.onLike,
    slidingStart: this.presentation.slidingStart,
    slide: this.presentation.slide,
    slidingEnd: this.presentation.slidingEnd,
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
              canLike={!!this.services.get('musicLibrary')}
              queueOpen={this.props.displayNowPlaying}
              queueView={this.props.queueView}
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
