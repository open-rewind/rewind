// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  PanResponder,
  StyleSheet,
  View,
  useAnimatedValue,
  useWindowDimensions,
  type GestureResponderHandlers,
} from 'react-native';
import {motion, ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import wakeLock from '../../shared/rewind-ui/native/wakeLock';

export const MINI_PLAYER_HEIGHT = 64;
interface Props {
  expanded: boolean;
  showMini: boolean;
  bottomInset: number;
  onOpen(): void;
  onClose(): void;
  onBack(): void;
  onMiniHeightChange?(height: number): void;
  onExpandedChange?(expanded: boolean): void;
  mini(active: boolean): React.ReactNode;
  children(progress: Animated.Value, drag: GestureResponderHandlers): React.ReactNode;
}

export default function PlayerSheet(props: Props) {
  const {expanded, bottomInset, showMini, onMiniHeightChange, onExpandedChange} = props;
  const {height: windowHeight} = useWindowDimensions();
  const [height, setHeight] = useState(windowHeight);
  const travel = Math.max(1, height - bottomInset - MINI_PLAYER_HEIGHT);
  const reduced = useContext(ReducedMotionContext);
  const progress = useAnimatedValue(0);
  const [presented, setPresented] = useState(expanded);
  const latest = useRef(props);
  latest.current = props;
  const drag = useRef<{origin?: number; distance: number; target: boolean} | null>(null);
  useEffect(() => {
    if (!expanded) return;
    wakeLock.activate();
    return () => {
      wakeLock.deactivate();
    };
  }, [expanded]);
  const settle = useCallback(
    (open: boolean) => {
      progress.stopAnimation();
      if (open) setPresented(true);
      if (reduced) {
        progress.setValue(Number(open));
        setPresented(open);
        return;
      }
      Animated.timing(progress, {
        toValue: Number(open),
        duration: motion.panel,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({finished}) => {
        if (finished && !open) setPresented(false);
      });
    },
    [progress, reduced],
  );
  useLayoutEffect(() => {
    drag.current = null;
    settle(expanded);
    return () => progress.stopAnimation();
  }, [expanded, progress, settle]);
  useLayoutEffect(() => {
    onMiniHeightChange?.(showMini ? MINI_PLAYER_HEIGHT : 0);
    return () => onMiniHeightChange?.(0);
  }, [onMiniHeightChange, showMini]);
  useLayoutEffect(() => {
    onExpandedChange?.(presented || expanded);
    return () => onExpandedChange?.(false);
  }, [onExpandedChange, presented, expanded]);
  useEffect(() => {
    if (!presented && !expanded) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (latest.current.expanded) latest.current.onBack();
      else {
        drag.current = null;
        settle(false);
      }
      return true;
    });
    return () => back.remove();
  }, [presented, expanded, settle]);
  const responders = useMemo(() => {
    const position = (origin: number, distance: number) =>
      Math.min(1, Math.max(0, origin - distance / travel));
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, {dx, dy}) =>
        Math.abs(dy) > 6 &&
        Math.abs(dy) > Math.abs(dx) * 1.3 &&
        (latest.current.expanded ? dy > 0 : dy < 0),
      onPanResponderGrant: () => {
        const gesture: NonNullable<typeof drag.current> = {
          distance: 0,
          target: latest.current.expanded,
        };
        drag.current = gesture;
        setPresented(true);
        progress.stopAnimation((value) => {
          if (gesture !== drag.current) return;
          gesture.origin = value;
          progress.setValue(position(value, gesture.distance));
        });
      },
      onPanResponderMove: (_, {dy}) => {
        if (!drag.current) return;
        drag.current.distance = dy;
        if (drag.current.origin !== undefined) progress.setValue(position(drag.current.origin, dy));
      },
      onPanResponderRelease: (_, {dy, vy}) => {
        const gesture = drag.current;
        if (!gesture) return;
        drag.current = null;
        const projected = position(gesture.origin ?? Number(gesture.target), dy + vy * 160);
        const open = projected > (gesture.target ? 0.65 : 0.35);
        if (open === latest.current.expanded) settle(open);
        else if (open) latest.current.onOpen();
        else latest.current.onClose();
      },
      onPanResponderTerminate: () => {
        drag.current = null;
        settle(latest.current.expanded);
      },
    });
  }, [progress, settle, travel]);
  const translateY = useMemo(
    () => progress.interpolate({inputRange: [0, 1], outputRange: [travel, 0]}),
    [progress, travel],
  );
  const miniOpacity = useMemo(
    () =>
      progress.interpolate({
        inputRange: [0, 0.16, 1],
        outputRange: [1, 0, 0],
        extrapolate: 'clamp',
      }),
    [progress],
  );
  const panelOpacity = useMemo(() => Animated.subtract(1, miniOpacity), [miniOpacity]);
  const full = presented || expanded;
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
            style={[
              StyleSheet.absoluteFill,
              {opacity: progress, backgroundColor: 'rgba(0,0,0,0.42)'},
            ]}
          />
          <Animated.View
            accessibilityViewIsModal
            importantForAccessibility={expanded ? 'yes' : 'no-hide-descendants'}
            style={[StyleSheet.absoluteFill, {opacity: panelOpacity, transform: [{translateY}]}]}
          >
            {props.children(progress, responders.panHandlers)}
          </Animated.View>
        </>
      )}
      {showMini && (
        <Animated.View
          {...responders.panHandlers}
          pointerEvents={expanded ? 'none' : 'auto'}
          importantForAccessibility={expanded ? 'no-hide-descendants' : 'auto'}
          style={[styles.mini, {bottom: bottomInset + 4, opacity: miniOpacity}]}
        >
          {props.mini(!full)}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  mini: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: MINI_PLAYER_HEIGHT - 8,
    borderRadius: 18,
    overflow: 'hidden',
  },
});
