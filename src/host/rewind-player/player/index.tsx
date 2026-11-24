import {
  collectTracks,
  showTrackDetails,
  choosePlaylist,
} from '../../shared/rewind-ui/modals/commands';
import stopTimer from '../../shared/rewind-ui/utils/stopTimer';
import universalNavigator from '../../shared/rewind-ui/utils/universalNavigator';
import {toast} from '../../shared/rewind-ui/native/toast';
import {getLyricIndex} from './lyricPosition';
import React from 'react';
import {Animated, View} from 'react-native';
import {DEVICE_HEIGHT} from '../../shared/rewind-ui/theme/constants';
import {Background} from '../../shared/rewind-ui/components';
import PlayerView, {MiniPlayerView} from './PlayerView';
import PlayerController from './PlayerController';
import styles, {BOTTOM_BAR_HEIGHT, SOFT_MENU_HEIGHT} from './styles';
import {isActiveQueue} from '../../shared/rewind-ui/player/types';
import {getPlayerQueue} from '../../shared/catalog-ui/services/cordisTracks';
import {officialCatalog} from '../../shared/catalog-ui/services/officialCatalog';

export default class Player extends PlayerController {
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
    if (
      !this.services.ui
        .pages()
        .some(({route}) => route?.name === 'CommentPage' && route.accepts(params))
    )
      return toast('当前音源未提供评论');
    universalNavigator.navigate('CommentPage', params);
    this.presentation.close();
  };
  actions = {
    changeSong: this.changeSong,
    open: this.presentation.open,
    close: this.presentation.close,
    detail: this.onDetail,
    play: this.playSound,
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
    const {expanded, playerStyle, hidePlayer} = this.state;
    if (hidePlayer || !isActiveQueue(getPlayerQueue(this.services))) return null;
    const {
      settings,
      bottomPaddingValue = 0,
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
    const fullPlayer = (expanded || playerStyle) && (
      <Animated.View
        pointerEvents={expanded ? 'auto' : 'none'}
        style={[
          styles.container,
          playerStyle,
          {
            opacity: this.presentation.expansion,
            transform: [
              {
                translateY: this.presentation.expansion.interpolate({
                  inputRange: [0, 1],
                  outputRange: [DEVICE_HEIGHT - BOTTOM_BAR_HEIGHT, 0],
                }),
              },
            ],
          },
        ]}
      >
        <PlayerView
          capabilities={capabilities}
          playback={this.state}
          queue={queue}
          settings={settings}
          actions={this.actions}
          animatedOpacity={this.presentation.animatedOpacity}
          lyricProgress={this.presentation.lyricProgress}
          lyric={lyric}
          hasTrans={hasTrans}
          gesture={{
            slider: this.presentation.sliderPanResponder,
            volume: this.presentation.volumePanResponder,
            y0: this.presentation.y0,
            sliding: this.presentation.sliding,
          }}
        />
      </Animated.View>
    );
    const bottomPadding = bottomPaddingValue + (settings.navbarPadding ? SOFT_MENU_HEIGHT : 0);
    return (
      <>
        <View
          pointerEvents={expanded ? 'none' : 'auto'}
          importantForAccessibility={expanded ? 'no-hide-descendants' : 'auto'}
          style={[
            styles.container,
            {overflow: 'hidden', height: BOTTOM_BAR_HEIGHT + bottomPadding},
          ]}
        >
          <View style={{height: '100%', width: '100%', paddingBottom: bottomPadding}}>
            <Background blur={settings.bottomBlur} bgStyle={{top: null, bottom: 0}} />
            <MiniPlayerView
              playback={this.state}
              queue={queue}
              settings={settings}
              actions={this.actions}
            />
          </View>
        </View>
        {fullPlayer}
      </>
    );
  }
}
