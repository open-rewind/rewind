import {
  collectTracks,
  showTrackDetails,
  choosePlaylist,
} from '../../shared/rewind-ui/modals/commands';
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
import {getPlayerQueue} from '../../shared/catalog-ui/services/cordisTracks';
import {officialCatalog} from '../../shared/catalog-ui/services/officialCatalog';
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
  onCollect = () =>
    collectTracks({
      api: this.activeQueue.api,
      song: this.activeQueue.songItem,
    });
  onDetail = () =>
    showTrackDetails({
      api: this.activeQueue.api,
      song: this.activeQueue.songItem,
      index: this.activeQueue.playingIndex,
    });
  onChangePlaylist = () => choosePlaylist();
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
  onTimer = () => stopTimer.open();
  onCheck = () => {
    const track = this.services.playback.snapshot().entry?.track;
    const statistics = this.services.get('playbackStatistics');
    if (!track || statistics?.sourceId !== track.ref.sourceId)
      return toast('当前音源未提供播放统计');
    if (this.props.settings.recordPlayCount) return statistics.record(track);
  };
  onComment = () => {
    const params = {api: this.activeQueue.api, song: this.activeQueue.songItem};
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
    comment: this.onComment,
    toggleFM: () => this.services.get('personalRadio')?.toggle(),
    timer: this.onTimer,
    recordPlay: this.onCheck,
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
    const current = this.services.playback.snapshot().entry?.track.ref.sourceId;
    const source = current ? this.services.sources.get(current) : undefined;
    const statistics = this.services.get('playbackStatistics');
    const capabilities = {
      social: !!officialCatalog(source),
      record:
        this.props.settings.recordPlayCount && !!statistics && statistics.sourceId === current,
      radio: !!this.services.get('personalRadio'),
      like: !!this.services.get('musicLibrary'),
    };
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
              capabilities={capabilities}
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
