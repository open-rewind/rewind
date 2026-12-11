// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Icon from './Icon';
import {useDisplayColors} from '../theme/useDisplayColors';
import {radius} from '../theme/tokens';

export default function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: string;
  title: string;
  description?: string;
  action?: {label: string; onPress(): void};
}) {
  const colors = useDisplayColors();
  return (
    <View style={styles.root}>
      <View style={[styles.badge, {backgroundColor: colors.bar}]}>
        <Icon name={icon} size={26} color={colors.secondaryText} />
      </View>
      <Text style={[styles.title, {color: colors.text}]}>{title}</Text>
      {!!description && (
        <Text style={[styles.description, {color: colors.secondaryText}]}>{description}</Text>
      )}
      {action && (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          style={({pressed}) => [styles.action, pressed && {opacity: 0.72}]}
        >
          <Text style={[styles.actionLabel, {color: colors.accent}]}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 56,
    gap: 8,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {fontSize: 16, fontWeight: '600', textAlign: 'center'},
  description: {fontSize: 13, lineHeight: 19, textAlign: 'center', maxWidth: 280},
  action: {
    marginTop: 4,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
  actionLabel: {fontSize: 14, fontWeight: '600'},
});
