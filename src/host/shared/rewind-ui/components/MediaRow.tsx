// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Pressable, StyleSheet, View} from 'react-native';
import type {ReactNode} from 'react';
import {EqualizerBars} from '@openrewind/core/ui';
import Artwork from './Artwork';
import Icon from './Icon';
import Text from './Text';
import {useDisplayColors} from '../theme/useDisplayColors';

interface Props {
  title: string;
  subtitle?: string;
  detail?: string;
  duration?: string;
  playing?: boolean;
  trailing?: {label: string; content: ReactNode};
  leading?: ReactNode;
  artwork?: string | null;
  round?: boolean;
  onPress(): void;
  onLongPress?(): void;
  onArtworkPress?(): void;
  artworkLabel?: string;
  onMorePress?(): void;
  moreLabel?: string;
  moreIcon?: string;
  disclosure?: {
    label: string;
    accessibilityLabel?: string;
    dots?: readonly string[];
    expanded: boolean;
  };
}

export default function MediaRow({
  title,
  subtitle,
  detail,
  duration,
  playing,
  trailing,
  leading,
  artwork,
  round,
  onPress,
  onLongPress,
  onArtworkPress,
  artworkLabel,
  onMorePress,
  moreLabel,
  moreIcon = 'dots-vertical',
  disclosure,
}: Props) {
  const colors = useDisplayColors();
  const cover = leading ?? <Artwork uri={artwork} style={[styles.cover, round && styles.round]} />;
  const active = playing !== undefined;
  return (
    <View style={[styles.row, active && styles.activeRow, active && {backgroundColor: colors.bar}]}>
      {onArtworkPress && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={artworkLabel}
          onPress={onArtworkPress}
          style={({pressed}) => [styles.artworkButton, pressed && styles.pressed]}
        >
          {cover}
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          title,
          subtitle,
          detail,
          duration,
          trailing?.label,
          disclosure?.accessibilityLabel ?? disclosure?.label,
        ]
          .filter(Boolean)
          .join('，')}
        accessibilityState={{expanded: disclosure?.expanded, selected: active}}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({pressed}) => [
          styles.media,
          onArtworkPress && styles.afterArtwork,
          pressed && !active && {backgroundColor: colors.bar},
        ]}
      >
        {!onArtworkPress && cover}
        <View style={styles.meta}>
          <Text
            style={[styles.name, {color: playing === undefined ? colors.text : colors.accent}]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {!!subtitle && (
            <Text style={[styles.subtitle, {color: colors.secondaryText}]} numberOfLines={1}>
              {subtitle}
            </Text>
          )}
          {!!detail && (
            <Text style={[styles.subtitle, {color: colors.secondaryText}]} numberOfLines={1}>
              {detail}
            </Text>
          )}
        </View>
        {playing !== undefined && <EqualizerBars playing={playing} color={colors.accent} />}
        {!!duration && (
          <Text style={[styles.duration, {color: colors.secondaryText}]}>{duration}</Text>
        )}
        {trailing?.content}
        {disclosure && (
          <View
            style={[styles.disclosure, {backgroundColor: colors.bar}]}
            importantForAccessibility="no-hide-descendants"
          >
            {!!disclosure.dots?.length && (
              <View style={styles.dots}>
                {disclosure.dots.map((tone, index) => (
                  <View
                    key={`${tone}-${index}`}
                    style={[
                      styles.dot,
                      {backgroundColor: tone, borderColor: colors.bar},
                      index > 0 && styles.dotOverlap,
                    ]}
                  />
                ))}
              </View>
            )}
            <Text numberOfLines={1} style={[styles.disclosureLabel, {color: colors.secondaryText}]}>
              {disclosure.label}
            </Text>
            <Icon
              name="chevron-down"
              size={16}
              color={colors.secondaryText}
              iconStyle={disclosure.expanded ? styles.expanded : undefined}
            />
          </View>
        )}
      </Pressable>
      {onMorePress && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={moreLabel}
          onPress={onMorePress}
          style={({pressed}) => [styles.more, pressed && {backgroundColor: colors.bar}]}
        >
          <Icon name={moreIcon} size={20} color={colors.secondaryText} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', borderRadius: 10},
  activeRow: {paddingHorizontal: 8, marginHorizontal: -8},
  media: {
    flex: 1,
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 8,
  },
  cover: {width: 46, height: 46, borderRadius: 8},
  round: {borderRadius: 23},
  artworkButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  afterArtwork: {paddingLeft: 10},
  meta: {flex: 1, gap: 3, paddingVertical: 6},
  name: {fontSize: 16, fontWeight: '600'},
  subtitle: {fontSize: 13},
  duration: {fontSize: 12, fontVariant: ['tabular-nums'], textAlign: 'right'},
  pressed: {opacity: 0.8},
  disclosure: {
    maxWidth: '48%',
    minHeight: 28,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dots: {flexDirection: 'row', alignItems: 'center'},
  dot: {width: 8, height: 8, borderRadius: 4, borderWidth: 1},
  dotOverlap: {marginLeft: -3},
  disclosureLabel: {flexShrink: 1, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums']},
  expanded: {transform: [{rotate: '180deg'}]},
  more: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 8},
});
