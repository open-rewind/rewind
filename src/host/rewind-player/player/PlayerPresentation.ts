import {Animated} from 'react-native';
import {motion} from '../../shared/rewind-ui/theme/motion';
import keys from '../../shared/rewind-ui/storage/keys';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import timer from './timer';
import wakeLock from '../../shared/rewind-ui/native/wakeLock';
import lyricPreferences from './lyricPreferences';
import type {PlayerState} from '../../shared/rewind-ui/player/types';
import type {UserInterface} from '@openrewind/core';

export function onReturnFromComment(ui: UserInterface, key: string, restore: () => void) {
  const origin = ui.currentStack;
  return ui.subscribe(() => {
    if (ui.currentStack === origin && !ui.stack(origin).some((page) => page.key === key)) restore();
  });
}

type PresentationState = Pick<
  PlayerState,
  'expanded' | 'url' | 'showLyric' | 'currentTime' | 'duration' | 'lyricFontSize' | 'showTrans'
>;
interface Host {
  reduceMotion(): boolean;
  getState(): PresentationState;
  getSong(): TrackFields;
  update(
    update: Partial<PresentationState> | ((state: PresentationState) => Partial<PresentationState>),
    onCommitted?: () => void,
  ): void;
  seek(seconds: number): void;
}

export default class PlayerPresentation {
  constructor(private readonly host: Host) {}
  reset() {
    this.lyricProgress.stopAnimation();
    this.lyricProgress.setValue(0);
    wakeLock.deactivate();
  }
  dispose() {
    this.reset();
    this.clearSliding();
  }
  slidingTimer: number | null = null;
  sliding = false;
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
    });
    wakeLock.deactivate();
  };
  toggleLyric = () => {
    const showLyric = !this.host.getState().showLyric;
    this.host.update({showLyric}, () => this.animateLyric(showLyric ? 1 : 0));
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
}
