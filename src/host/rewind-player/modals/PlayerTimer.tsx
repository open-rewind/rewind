// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Pressable, StyleSheet, Text, ScrollView} from 'react-native';
import {FloatingSheet} from '@openrewind/core/ui';
import {useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';

export default function PlayerTimer({
  dark,
  close,
  sleepUntil,
  sleepAtEnd,
  set,
}: {
  dark: boolean;
  close(): void;
  sleepUntil?: number;
  sleepAtEnd?: boolean;
  set(minutes: number): void;
}) {
  const colors = useDisplayColors(dark);
  const times = [15, 30, 45, 60, 90, -1];
  if (sleepUntil || sleepAtEnd) times.unshift(0);
  return (
    <FloatingSheet open close={close} dark={dark}>
      <ScrollView contentContainerStyle={styles.body}>
        <Text accessibilityRole="header" style={[styles.title, {color: colors.text}]}>
          睡眠定时
        </Text>
        {times.map((minutes) => (
          <Pressable
            key={minutes}
            accessibilityRole="button"
            style={styles.row}
            onPress={() => {
              set(minutes);
              close();
            }}
          >
            <Text style={[styles.label, {color: minutes ? colors.text : colors.accent}]}>
              {minutes === -1 ? '本曲结束时' : minutes ? minutes + ' 分钟' : '取消定时'}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </FloatingSheet>
  );
}

const styles = StyleSheet.create({
  body: {paddingHorizontal: 20},
  title: {fontSize: 22, fontWeight: '700', marginBottom: 8},
  row: {minHeight: 48, justifyContent: 'center'},
  label: {fontSize: 16, fontVariant: ['tabular-nums']},
});
