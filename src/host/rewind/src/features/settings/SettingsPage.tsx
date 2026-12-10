// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {PropsWithChildren} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import Animated, {useAnimatedScrollHandler, useSharedValue} from 'react-native-reanimated';
import {SafeAreaView} from 'react-native-safe-area-context';
import Icon from '../../../../shared/rewind-ui/components/Icon';
import CollapsingHeader, {
  collapsedHeaderHeight,
  LargeHeading,
} from '../../../../shared/rewind-ui/components/CollapsingHeader';
import {useDisplayColors} from '../../../../shared/rewind-ui/theme/useDisplayColors';

export default function SettingsPage({
  title,
  goBack,
  children,
}: PropsWithChildren<{title: string; goBack(): void}>) {
  const colors = useDisplayColors();
  const offset = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler(({contentOffset}) => offset.set(contentOffset.y));
  return (
    <SafeAreaView style={[styles.surface, {backgroundColor: colors.page}]} edges={['top']}>
      <View style={styles.root}>
        <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16}>
          <LargeHeading title={title} />
          <View style={styles.list}>{children}</View>
        </Animated.ScrollView>
        <CollapsingHeader
          title={title}
          offset={offset}
          leading={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="返回"
              style={styles.back}
              onPress={goBack}
            >
              <Icon name="arrow-left" size={23} />
            </Pressable>
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  surface: {flex: 1},
  root: {flex: 1, paddingTop: collapsedHeaderHeight},
  back: {width: 54, height: collapsedHeaderHeight, alignItems: 'center', justifyContent: 'center'},
  list: {paddingHorizontal: 16, paddingBottom: 32, gap: 22},
});
