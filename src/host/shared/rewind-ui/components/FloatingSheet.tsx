// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useContext, useEffect, useRef, type PropsWithChildren} from 'react';
import {findNodeHandle, Modal, Pressable, StyleSheet, View} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {GestureDetector, GestureHandlerRootView, usePanGesture} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {scheduleOnRN} from 'react-native-worklets';
import {device} from '../native/info';
import {ReducedMotionContext} from '../theme/motion';
import {motion, radius} from '../theme/tokens';
import {displayColors} from '../theme/artworkColors';
import {DisplayThemeContext} from '../theme/displayThemeContext';
import {SurfaceTheme, useDisplayColors} from '../theme/useDisplayColors';

export default function FloatingSheet({
  open,
  close,
  dark,
  background,
  children,
}: PropsWithChildren<{
  open: boolean;
  close(): void;
  dark?: boolean;
  background?: React.ReactElement;
}>) {
  const theme = useDisplayColors();
  const colors = dark ? displayColors(false) : theme;
  const light = colors === displayColors(true);
  const reduced = useContext(ReducedMotionContext);
  const sheet = useRef<View>(null);
  const offset = useSharedValue(reduced ? 0 : 80);
  const distance = useSharedValue(480);
  const shown = useSharedValue(0);
  const shade = useAnimatedStyle(() => ({
    opacity: shown.get() * (1 - Math.min(1, offset.get() / distance.get())),
  }));
  function dismiss() {
    shown.set(
      withTiming(0, {duration: reduced ? 90 : 180}, (finished) => {
        if (finished) scheduleOnRN(close);
      }),
    );
    if (!reduced) offset.set(withTiming(distance.get(), {duration: 180}));
  }
  const origin = useSharedValue(0);
  const motionStyle = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{translateY: offset.get()}],
  }));
  const gesture = usePanGesture({
    activeOffsetY: 6,
    failOffsetX: [-12, 12],
    onActivate: () => {
      cancelAnimation(offset);
      origin.set(offset.get());
    },
    onUpdate: ({translationY}) => {
      if (!reduced) offset.set(Math.max(0, origin.get() + translationY));
    },
    onDeactivate: ({canceled, translationY, velocityY}) => {
      if (!canceled && translationY + Math.max(0, velocityY) * 0.15 > 90) {
        if (reduced) scheduleOnRN(close);
        else
          offset.set(
            withTiming(distance.get(), {duration: 180}, (finished) => {
              if (finished) scheduleOnRN(close);
            }),
          );
      } else {
        offset.set(withSpring(0, {...motion.SNAP, velocity: velocityY}));
      }
    },
  });
  function updateBars() {
    const tag = findNodeHandle(sheet.current);
    if (tag != null) device.setModalAppearance(tag, light);
  }
  useEffect(() => {
    if (open) updateBars();
  }, [light, open]);
  useEffect(() => {
    if (open) {
      shown.set(withTiming(1, {duration: reduced ? 100 : 160}));
      offset.set(withTiming(0, {duration: motion.panel}));
    } else {
      cancelAnimation(offset);
      shown.set(0);
      offset.set(reduced ? 0 : 80);
    }
  }, [offset, open, reduced, shown]);
  return (
    <Modal
      visible={open}
      transparent
      animationType="none"
      onRequestClose={dismiss}
      onShow={updateBars}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider style={styles.overlay}>
          <Animated.View style={[styles.backdrop, shade]}>
            <Pressable
              accessible={false}
              importantForAccessibility="no"
              onPress={dismiss}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
          <Animated.View
            onLayout={({nativeEvent}) => distance.set(Math.max(1, nativeEvent.layout.height))}
            style={[
              styles.sheet,
              background && {overflow: 'hidden'},
              {backgroundColor: dark ? 'rgba(22,22,26,0.96)' : colors.bar},
              motionStyle,
            ]}
          >
            {background}
            <SafeAreaView
              ref={sheet}
              accessibilityViewIsModal
              edges={['bottom', 'left', 'right']}
              style={styles.content}
            >
              <GestureDetector gesture={gesture}>
                <View collapsable={false} style={styles.handleArea}>
                  <View style={[styles.handle, {backgroundColor: colors.muted}]} />
                </View>
              </GestureDetector>
              <SurfaceTheme.Provider value={colors}>
                <DisplayThemeContext.Provider value={colors}>
                  {children}
                </DisplayThemeContext.Provider>
              </SurfaceTheme.Provider>
            </SafeAreaView>
          </Animated.View>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1},
  overlay: {flex: 1, justifyContent: 'flex-end'},
  backdrop: {...StyleSheet.absoluteFill, backgroundColor: 'rgba(10,10,12,0.46)'},
  sheet: {maxHeight: '86%', borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet},
  content: {flexShrink: 1, paddingBottom: 8},
  handleArea: {height: 28, alignItems: 'center', justifyContent: 'center'},
  handle: {width: 36, height: 4, borderRadius: 2, opacity: 0.55},
});
