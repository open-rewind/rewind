// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {themedStyles, useDisplayColors} from '../rewind-ui/theme/useDisplayColors';
import type {PropsWithChildren} from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import Artwork from '../rewind-ui/components/Artwork';
import Text from '../rewind-ui/components/Text';

export function UserProfileAction({
  label,
  link = false,
  onPress,
}: {
  label: string;
  link?: boolean;
  onPress(): void;
}) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  const colors = themeColors;
  return (
    <Pressable
      accessibilityRole={link ? 'link' : 'button'}
      onPress={onPress}
      style={({pressed}) => [
        styles.action,
        {backgroundColor: colors.bar},
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

export default function UserProfileHeader({
  name,
  avatar,
  source,
  subtitle,
  children,
}: PropsWithChildren<{name?: string | null; avatar?: string; source: string; subtitle?: string}>) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  return (
    <View style={styles.profile}>
      <Artwork uri={avatar} style={styles.avatar} />
      {name && (
        <Text accessibilityRole="header" selectable style={styles.name}>
          {name}
        </Text>
      )}
      <Text style={styles.byline}>{source}</Text>
      {subtitle && <Text style={styles.byline}>{subtitle}</Text>}
      {children}
    </View>
  );
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    profile: {alignItems: 'center', padding: 24, gap: 8},
    avatar: {width: 108, height: 108, borderRadius: 54, marginVertical: 8},
    name: {fontSize: 26, fontWeight: '700', textAlign: 'center'},
    byline: {color: themeColors.secondaryText, textAlign: 'center'},
    action: {
      marginTop: 8,
      minHeight: 48,
      justifyContent: 'center',
      borderRadius: 12,
      paddingHorizontal: 20,
    },
    pressed: {opacity: 0.7},
    actionLabel: {color: themeColors.accent, fontWeight: '600'},
  }),
);
