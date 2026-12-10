// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useCallback, useContext, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {BackHandler, StyleSheet, View, useWindowDimensions} from 'react-native';
import {GestureDetector, usePanGesture} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import {scheduleOnRN} from 'react-native-worklets';
import {motion, ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import {dockInset, radius} from '../../shared/rewind-ui/theme/tokens';
import wakeLock from '../../shared/rewind-ui/native/wakeLock';

export const MINI_PLAYER_HEIGHT = 66;
export type PlayerDrag = (child: React.ReactElement) => React.ReactElement;

function DragRegion({
  children,
  progress,
  expanded,
  reduced,
  travel,
  showPanel,
  commitDrag,
  finishClose,
}: React.PropsWithChildren<{
  progress: SharedValue<number>;
  expanded: boolean;
  reduced: boolean;
  travel: number;
  showPanel(): void;
  commitDrag(open: boolean): void;
  finishClose(): void;
}>) {
  const origin = useSharedValue(0);
  const gesture = usePanGesture({
    activeOffsetY: expanded ? 8 : -8,
    failOffsetX: [-10, 10],
    onActivate: () => {
      cancelAnimation(progress);
      origin.set(progress.get());
      scheduleOnRN(showPanel);
    },
    onUpdate: ({translationY}) => {
      if (!reduced) progress.set(Math.max(0, Math.min(1, origin.get() - translationY / travel)));
    },
    onDeactivate: ({canceled, translationY, velocityY}) => {
      const projected = origin.get() - (translationY + velocityY * 0.16) / travel;
      const open = canceled ? expanded : projected > (expanded ? 0.65 : 0.35);
      scheduleOnRN(commitDrag, open);
      const done = (finished?: boolean) => {
        if (finished && !open) scheduleOnRN(finishClose);
      };
      if (reduced) {
        progress.set(withTiming(Number(open), {duration: motion.state}, done));
        return;
      }
      progress.set(
        withSpring(
          Number(open),
          {
            ...motion.SNAP,
            velocity: canceled ? 0 : -velocityY / travel,
          },
          done,
        ),
      );
    },
  });
  return <GestureDetector gesture={gesture}>{children}</GestureDetector>;
}

interface Props {
  expanded: boolean;
  showMini: boolean;
  bottomInset: number;
  onOpen(): void;
  onClose(): void;
  onBack(): void;
  onDismissed?(): void;
  onMiniHeightChange?(height: number): void;
  onExpandedChange?(expanded: boolean): void;
  mini(active: boolean): React.ReactNode;
  children(progress: SharedValue<number>, drag: PlayerDrag): React.ReactNode;
}

export default function PlayerSheet(props: Props) {
  const {expanded, bottomInset, showMini, onMiniHeightChange, onExpandedChange} = props;
  const {height: windowHeight} = useWindowDimensions();
  const [height, setHeight] = useState(windowHeight);
  const travel = Math.max(1, height - bottomInset - MINI_PLAYER_HEIGHT);
  const reduced = useContext(ReducedMotionContext);
  const progress = useSharedValue(Number(expanded));
  const [presented, setPresented] = useState(expanded);
  const latest = useRef(props);
  latest.current = props;
  const gestureTarget = useRef<boolean | undefined>(undefined);
  const showPanel = useCallback(() => setPresented(true), []);
  const finishClose = useCallback(() => setPresented(false), []);
  const commitDrag = useCallback((open: boolean) => {
    const current = latest.current;
    if (open === current.expanded) return;
    gestureTarget.current = open;
    if (open) current.onOpen();
    else current.onClose();
  }, []);
  useEffect(() => {
    if (!expanded) return;
    wakeLock.activate();
    return () => {
      wakeLock.deactivate();
    };
  }, [expanded]);
  const settle = useCallback(
    (open: boolean) => {
      cancelAnimation(progress);
      if (open) setPresented(true);
      progress.set(
        withTiming(
          Number(open),
          {duration: reduced ? motion.state : motion.panel, easing: Easing.out(Easing.cubic)},
          (finished) => {
            if (finished && !open) scheduleOnRN(finishClose);
          },
        ),
      );
    },
    [finishClose, progress, reduced],
  );
  useLayoutEffect(() => {
    if (gestureTarget.current !== expanded) settle(expanded);
    gestureTarget.current = undefined;
  }, [expanded, settle]);
  useLayoutEffect(() => {
    onMiniHeightChange?.(showMini ? MINI_PLAYER_HEIGHT : 0);
  }, [onMiniHeightChange, showMini]);
  useLayoutEffect(() => {
    onExpandedChange?.(presented || expanded);
  }, [onExpandedChange, presented, expanded]);
  useLayoutEffect(() => () => onMiniHeightChange?.(0), [onMiniHeightChange]);
  useLayoutEffect(() => () => onExpandedChange?.(false), [onExpandedChange]);
  useEffect(() => {
    if (!presented && !expanded) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (latest.current.expanded) latest.current.onBack();
      else settle(false);
      return true;
    });
    return () => back.remove();
  }, [presented, expanded, settle]);
  const drag: PlayerDrag = (child) => (
    <DragRegion
      progress={progress}
      expanded={expanded}
      reduced={reduced}
      travel={travel}
      showPanel={showPanel}
      commitDrag={commitDrag}
      finishClose={finishClose}
    >
      {child}
    </DragRegion>
  );
  const backdrop = useAnimatedStyle(() => ({opacity: progress.get()}));
  const miniStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 1 - progress.get() : interpolate(progress.get(), [0, 0.16], [1, 0], 'clamp'),
  }));
  const panelStyle = useAnimatedStyle(() => ({
    opacity: reduced ? progress.get() : interpolate(progress.get(), [0, 0.16], [0, 1], 'clamp'),
    transform: [{translateY: reduced ? 0 : (1 - progress.get()) * travel}],
  }));
  const full = presented || expanded;
  const wasFull = useRef(false);
  useLayoutEffect(() => {
    const dismissed = wasFull.current && !full;
    wasFull.current = full;
    if (dismissed) latest.current.onDismissed?.();
  }, [full]);
  return (
    <View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      onLayout={({nativeEvent: {layout}}) => setHeight(layout.height)}
    >
      {full && (
        <>
          <Animated.View
            pointerEvents="auto"
            style={[StyleSheet.absoluteFill, {backgroundColor: 'rgba(0,0,0,0.42)'}, backdrop]}
          />
          <Animated.View
            accessibilityViewIsModal
            importantForAccessibility={expanded ? 'yes' : 'no-hide-descendants'}
            style={[StyleSheet.absoluteFill, panelStyle]}
          >
            {props.children(progress, drag)}
          </Animated.View>
        </>
      )}
      {showMini &&
        drag(
          <Animated.View
            pointerEvents={expanded ? 'none' : 'auto'}
            importantForAccessibility={expanded ? 'no-hide-descendants' : 'auto'}
            style={[styles.mini, {bottom: bottomInset + 8}, miniStyle]}
          >
            {props.mini(!full)}
          </Animated.View>,
        )}
    </View>
  );
}

const styles = StyleSheet.create({
  mini: {
    position: 'absolute',
    left: dockInset,
    right: dockInset,
    height: MINI_PLAYER_HEIGHT - 8,
    borderRadius: radius.mini,
    overflow: 'hidden',
  },
});
