// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {PropsWithChildren} from 'react';
import {Image, Pressable, ScrollView, StyleSheet, Switch, Text, View} from 'react-native';
import {Icon, PageContainer} from '../../../../shared/rewind-ui/components';
import {palette} from '../../../../shared/rewind-ui/theme/constants';

export function SettingsList({
  title,
  goBack,
  children,
}: PropsWithChildren<{title: string; goBack(): void}>) {
  return (
    <PageContainer largeTitle title={title} goBack={goBack}>
      <ScrollView contentContainerStyle={styles.list}>{children}</ScrollView>
    </PageContainer>
  );
}

export function Group({title, children}: PropsWithChildren<{title?: string}>) {
  return (
    <View style={styles.group}>
      {title && (
        <Text accessibilityRole="header" style={styles.heading}>
          {title}
        </Text>
      )}
      <View style={styles.rows}>{children}</View>
    </View>
  );
}

interface RowProps {
  avatar?: string;
  title: string;
  value?: string;
  checked?: boolean;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}

export function Row({title, value, checked, selected, disabled, onPress, avatar}: RowProps) {
  const isSwitch = checked !== undefined;
  const pressable = !!onPress;
  return (
    <Pressable
      accessibilityRole={
        isSwitch ? 'switch' : selected !== undefined ? 'radio' : pressable ? 'button' : 'text'
      }
      accessibilityState={{checked: checked ?? selected, disabled: disabled || undefined}}
      accessibilityLabel={value ? title + ', ' + value : title}
      disabled={disabled || !pressable}
      onPress={onPress}
      style={({pressed}) => [styles.row, pressed && styles.pressed]}
    >
      {avatar && <Image source={{uri: avatar}} style={{width: 36, height: 36, borderRadius: 18}} />}
      <Text style={styles.label}>{title}</Text>
      {value && <Text style={styles.value}>{value}</Text>}
      {isSwitch ? (
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Switch
            value={checked}
            trackColor={{true: palette.accent, false: palette.border}}
            thumbColor={checked ? palette.onAccent : palette.secondaryText}
          />
        </View>
      ) : selected !== undefined ? (
        selected && <Icon name="check" size={21} color={palette.accent} />
      ) : (
        pressable && <Icon name="chevron-right" size={21} color={palette.secondaryText} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: {paddingHorizontal: 16, paddingBottom: 32, gap: 22},
  group: {gap: 7},
  heading: {paddingHorizontal: 12, color: palette.secondaryText, fontSize: 14, fontWeight: '600'},
  rows: {borderRadius: 12, overflow: 'hidden', backgroundColor: palette.surface},
  row: {
    paddingHorizontal: 14,
    minHeight: 50,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pressed: {backgroundColor: palette.elevated},
  label: {flex: 1, fontSize: 17, color: palette.text},
  value: {flexShrink: 1, fontSize: 15, color: palette.secondaryText, textAlign: 'right'},
});
