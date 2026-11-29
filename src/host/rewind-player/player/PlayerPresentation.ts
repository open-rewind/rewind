import {Animated, PanResponder} from 'react-native';
import type {
  GestureResponderEvent,
  PanResponderGestureState,
  PanResponderInstance,
} from 'react-native';
import {DEVICE_WIDTH} from '../../shared/rewind-ui/theme/constants';
import {motion} from '../../shared/rewind-ui/theme/motion';
import keys from '../../shared/rewind-ui/storage/keys';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import timer from './timer';
import AudioPlayer from '../../shared/rewind-ui/native/audioPlayer';
import wakeLock from '../../shared/rewind-ui/native/wakeLock';
import gestures from './gestures';
import lyricPreferences from './lyricPreferences';
import type {PlayerState} from '../../shared/rewind-ui/player/types';

type PresentationState = Pick<
  PlayerState,
  | 'expanded'
  | 'url'
  | 'showLyric'
  | 'showSlider'
  | 'showCoverElevation'
  | 'showTool'
  | 'currentTime'
  | 'duration'
  | 'lyricFontSize'
  | 'showTrans'
>;
interface Host {
  reduceMotion(): boolean;
  getState(): PresentationState;
  getSong(): TrackFields;
  update(
    update: Partial<PresentationState> | ((state: PresentationState) => Partial<PresentationState>),
    onCommitted?: () => void,
  ): void;
  togglePlay(): void;
  seek(seconds: number): void;
  refreshTime(): void;
}

export default class PlayerPresentation {
  constructor(private readonly host: Host) {}
  initialize() {
    this.sliderPanResponder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => false,
      onPanResponderGrant: (_, gesture) => {
        this.slidingStart();
        this.y0 = gesture.moveY;
        this.edgeStartTime = this.host.getState().currentTime;
      },
      onPanResponderMove: this.sliderMove,
      onPanResponderRelease: this.sliderRelease,
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => {
        this.clearSliding();
        this.host.refreshTime();
      },
    });
    this.volumePanResponder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => false,
      onPanResponderRelease: (_, gesture) => {
        if (Math.abs(gesture.dy) > 20) AudioPlayer.showSystemStreamVolumeUI();
      },
      onPanResponderTerminationRequest: () => false,
    });
  }
  reset() {
    this.lyricProgress.stopAnimation();
    this.lyricProgress.setValue(0);
    wakeLock.deactivate();
  }
  dispose() {
    this.reset();
    this.clearSliding();
  }
  sliderPanResponder?: PanResponderInstance;
  volumePanResponder?: PanResponderInstance;
  y0: number | null = null;
  slidingTimer: number | null = null;
  sliding = false;
  edgeStartTime = 0;
  lyricProgress = new Animated.Value(0);
  animateLyric(toValue: number) {
    this.lyricProgress.stopAnimation();
    if (this.host.reduceMotion()) {
      this.lyricProgress.setValue(toValue);
      return;
    }
    Animated.timing(this.lyricProgress, {
      toValue,
      duration: motion.state,
      useNativeDriver: true,
    }).start();
  }
  onBackPress = () => {
    if (this.host.getState().showLyric) {
      this.toggleLyric();
      return true;
    }
    if (this.host.getState().expanded) {
      this.close();
      return true;
    }
    return false;
  };
  open = () => {
    this.host.update({
      url: extractFullInfo(this.host.getSong(), 'big').img,
      expanded: true,
      showSlider: true,
    });
    wakeLock.activate();
  };
  close = () => {
    this.clearSliding();
    this.lyricProgress.stopAnimation();
    this.lyricProgress.setValue(0);
    this.host.update({
      url: extractFullInfo(this.host.getSong()).img,
      expanded: false,
      showLyric: false,
      showSlider: false,
    });
    wakeLock.deactivate();
  };
  toggleLyric = () => {
    const showLyric = !this.host.getState().showLyric;
    this.host.update({showLyric}, () => this.animateLyric(showLyric ? 1 : 0));
  };
  toggleTools = () => {
    this.host.update(
      (state) => ({
        showTool: !state.showTool,
      }),
      () => lyricPreferences.save(keys.showToolBtnStatus, this.host.getState().showTool),
    );
  };
  changeFontSize = (lyricFontSize: number) => {
    this.host.update({
      lyricFontSize,
    });
    lyricPreferences.save(keys.lyricFontSize, lyricFontSize);
  };
  toggleTranslation = () => {
    this.host.update(
      (state) => ({
        showTrans: !state.showTrans,
      }),
      () => lyricPreferences.save(keys.showTrans, this.host.getState().showTrans),
    );
  };
  private clearSliding() {
    if (this.slidingTimer !== null) timer.clearTimeout(this.slidingTimer);
    this.slidingTimer = null;
    this.sliding = false;
    this.y0 = null;
  }
  slidingStart = () => {
    this.clearSliding();
    this.sliding = true;
  };
  slide = (currentTime: number) => {
    this.sliding = true;
    this.host.update({
      currentTime,
    });
  };
  slidingEnd = (seconds: number) => {
    this.host.seek(seconds);
    this.slidingTimer = timer.setTimeout(() => {
      this.sliding = false;
      this.slidingTimer = null;
    }, 500);
  };
  sliderMove = (_: GestureResponderEvent, gesture: PanResponderGestureState) => {
    if (gesture.x0 < 15 || gesture.x0 > DEVICE_WIDTH - 15) return;
    const delta = Math.floor(
      (gestures.stepMap(gesture.moveY - this.y0!) / 200) * this.host.getState().duration,
    );
    this.y0 = gesture.moveY;
    this.slide(
      Math.max(
        0,
        Math.min(this.host.getState().duration, this.host.getState().currentTime + delta),
      ),
    );
  };
  sliderRelease = (_: GestureResponderEvent, gesture: PanResponderGestureState) => {
    const time = this.host.getState().currentTime;
    if (gestures.isOverEdge({gestureState: gesture, DEVICE_WIDTH})) {
      this.sliding = false;
      this.host.refreshTime();
    } else if (Math.abs(time - this.edgeStartTime) < 5) {
      this.sliding = false;
      this.host.togglePlay();
      this.host.refreshTime();
    } else {
      this.slidingEnd(time);
    }
    this.y0 = null;
  };
}
