import {Animated} from 'react-native';
import {motion} from '../../shared/rewind-ui/theme/motion';
import keys from '../../shared/rewind-ui/storage/keys';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import timer from './timer';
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
  'expanded' | 'url' | 'showLyric' | 'lyricFontSize' | 'showTrans'
>;
export interface PlaybackPosition {
  snapshot(): number;
  subscribe(listener: () => void): () => void;
}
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
  private nativePosition = 0;
  private visiblePosition = 0;
  private readonly positionListeners = new Set<() => void>();
  readonly position: PlaybackPosition = {
    snapshot: () => this.visiblePosition,
    subscribe: (listener) => {
      this.positionListeners.add(listener);
      return () => this.positionListeners.delete(listener);
    },
  };
  syncPosition(seconds: number) {
    this.nativePosition = seconds;
    if (!this.sliding) this.publishPosition(seconds);
  }
  private publishPosition(seconds: number) {
    if (this.visiblePosition === seconds) return;
    this.visiblePosition = seconds;
    for (const listener of this.positionListeners) listener();
  }
  reset() {
    this.lyricProgress.stopAnimation();
    this.lyricProgress.setValue(0);
  }
  dispose() {
    this.reset();
    this.cancelScrub();
    this.positionListeners.clear();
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
  };
  close = () => {
    this.cancelScrub();
    this.host.update({expanded: false});
  };
  onDismissed = () => {
    const state = this.host.getState();
    if (state.expanded || !state.showLyric) return;
    this.reset();
    this.host.update({showLyric: false});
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
  cancelScrub() {
    if (this.slidingTimer !== null) timer.clearTimeout(this.slidingTimer);
    this.slidingTimer = null;
    this.sliding = false;
  }
  slidingStart = () => {
    this.cancelScrub();
    this.sliding = true;
  };
  slidingEnd = (seconds: number) => {
    this.cancelScrub();
    this.sliding = true;
    this.publishPosition(seconds);
    this.host.seek(seconds);
    this.slidingTimer = timer.setTimeout(() => {
      this.sliding = false;
      this.slidingTimer = null;
      this.publishPosition(this.nativePosition);
    }, 500);
  };
}
