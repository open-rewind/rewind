// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {themedStyles, useDisplayColors} from '../../../../shared/rewind-ui/theme/useDisplayColors';
import type {PropsWithChildren} from 'react';
import {Image, Pressable, StyleSheet, Switch, Text, View} from 'react-native';
import {Icon} from '../../../../shared/rewind-ui/components';

export function Group({title, children}: PropsWithChildren<{title?: string}>) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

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
  leading?: React.ReactNode;
  title: string;
  value?: string;
  checked?: boolean;
  selected?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}

export function Row({
  title,
  value,
  checked,
  selected,
  disabled,
  onPress,
  avatar,
  leading,
}: RowProps) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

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
      {leading}
      {avatar && <Image source={{uri: avatar}} style={{width: 36, height: 36, borderRadius: 18}} />}
      <Text style={styles.label}>{title}</Text>
      {value && <Text style={styles.value}>{value}</Text>}
      {isSwitch ? (
        <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
          <Switch
            value={checked}
            trackColor={{true: themeColors.accent, false: themeColors.border}}
            thumbColor={checked ? themeColors.onAccent : themeColors.secondaryText}
          />
        </View>
      ) : selected !== undefined ? (
        selected && <Icon name="check" size={21} color={themeColors.accent} />
      ) : (
        pressable && <Icon name="chevron-right" size={21} color={themeColors.secondaryText} />
      )}
    </Pressable>
  );
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    group: {gap: 7},
    heading: {
      color: themeColors.text,
      fontSize: 21,
      fontWeight: '700',
    },
    rows: {borderRadius: 12, overflow: 'hidden', backgroundColor: themeColors.bar},
    row: {
      paddingHorizontal: 14,
      minHeight: 56,
      paddingVertical: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    pressed: {backgroundColor: themeColors.elevated},
    label: {flex: 1, fontSize: 16, color: themeColors.text},
    value: {flexShrink: 1, fontSize: 15, color: themeColors.secondaryText, textAlign: 'right'},
  }),
);
