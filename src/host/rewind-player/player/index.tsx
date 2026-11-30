import {
  collectTracks,
  showTrackDetails,
  choosePlaylist,
} from '../../shared/rewind-ui/modals/commands';
import stopTimer from '../../shared/rewind-ui/utils/stopTimer';
import {toast} from '../../shared/rewind-ui/native/toast';
import {getLyricIndex} from './lyricPosition';
import React from 'react';
import {Modal, StyleSheet, View} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {MenuProvider, type MenuContext} from 'react-native-popup-menu';
import {Background} from '../../shared/rewind-ui/components';
import {palette} from '../../shared/rewind-ui/theme/constants';
import PlayerView, {MiniPlayerView} from './PlayerView';
import PlayerController from './PlayerController';
import {isActiveQueue} from '../../shared/rewind-ui/player/types';
import {getPlayerQueue} from '../../shared/catalog-ui/services/cordisTracks';
import {officialCatalog} from '../../shared/catalog-ui/services/officialCatalog';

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
    this.presentation.onBackPress();
  };

  likeRequest: number | null = null;
  onLike = async () => {
    const request = this.playbackRequest;
    if (this.likeRequest === request) return;
    this.likeRequest = request;
    this.setState({likePending: true});
    try {
      await this.resources.toggleLike(
        this.activeQueue.songItem,
        this.activeQueue.api,
        this.state.isLike,
        request,
      );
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
  onNowPlaying = () => this.props.setDisplayNowPlaying(true);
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
    this.stopWatchingComment = ui.subscribe(() => {
      if (ui.stack().some(({key}) => key === instance.key)) return;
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
    close: this.presentation.close,
    detail: this.onDetail,
    togglePlay: this.togglePlay,
    showQueue: this.onNowPlaying,
    changePlayMode: this.queue.changeMode,
    toggleLyric: this.presentation.toggleLyric,
    seek: this.seekTo,
    toggleTranslation: this.presentation.toggleTranslation,
    changeFontSize: this.presentation.changeFontSize,
    getLyricIndex,
    toggleTools: this.presentation.toggleTools,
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
      settings,
      bottomPaddingValue = 0,
      showMiniPlayer = true,
      light,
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
      record: !!statistics && statistics.sourceId === current,
      radio: !!this.services.get('personalRadio'),
    };
    return (
      <>
        {showMiniPlayer && (
          <View
            key={`mini:${light}`}
            pointerEvents={fullscreen ? 'none' : 'auto'}
            importantForAccessibility={fullscreen ? 'no-hide-descendants' : 'auto'}
            style={[styles.miniPlayer, {marginBottom: 4 + bottomPaddingValue}]}
          >
            <Background blur={settings.bottomBlur} bgStyle={styles.miniBackground} />
            <MiniPlayerView
              playback={this.state}
              queue={queue}
              settings={settings}
              actions={this.actions}
            />
          </View>
        )}
        <Modal
          visible={fullscreen}
          onRequestClose={this.onRequestClose}
          animationType={this.context ? 'none' : 'slide'}
          statusBarTranslucent
          navigationBarTranslucent
        >
          <SafeAreaProvider key={String(light)} style={styles.fullscreen}>
            <SafeAreaView style={styles.fullscreen}>
              <MenuProvider ref={this.modalMenu} skipInstanceCheck>
                <PlayerView
                  sourceName={source?.name}
                  capabilities={capabilities}
                  playback={this.state}
                  queue={queue}
                  settings={settings}
                  actions={this.actions}
                  lyricProgress={this.presentation.lyricProgress}
                  lyric={lyric}
                  hasTrans={hasTrans}
                  gesture={{
                    slider: this.presentation.sliderPanResponder,
                    volume: this.presentation.volumePanResponder,
                    sliding: this.presentation.sliding,
                  }}
                />
              </MenuProvider>
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>
      </>
    );
  }
}

const styles = StyleSheet.create({
  miniPlayer: {
    height: 60,
    borderRadius: 16,
    marginHorizontal: 12,
    marginTop: 4,
    overflow: 'hidden',
    backgroundColor: palette.surface,
  },
  miniBackground: {height: '100%', backgroundColor: 'transparent'},
  fullscreen: {flex: 1, backgroundColor: palette.background},
});
