// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useState} from 'react';
import {Image, StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import Icon from './Icon';
import {useDisplayColors} from '../theme/useDisplayColors';
import {radius} from '../theme/tokens';

export default function Artwork({
  uri,
  style,
  iconSize = 22,
  fadeDuration,
  onLoad,
}: {
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
  iconSize?: number;
  fadeDuration?: number;
  onLoad?(uri: string): void;
}) {
  const [failedUri, setFailedUri] = useState<string>();
  const colors = useDisplayColors();
  const borderRadius = StyleSheet.flatten(style)?.borderRadius ?? radius.art;
  return (
    <View
      style={[styles.surface, {backgroundColor: colors.elevated}, style]}
      importantForAccessibility="no-hide-descendants"
    >
      {uri && uri !== failedUri ? (
        <Image
          resizeMethod="resize"
          fadeDuration={fadeDuration}
          source={{uri}}
          style={StyleSheet.absoluteFill}
          onError={() => setFailedUri(uri)}
          onLoad={onLoad ? () => onLoad(uri) : undefined}
        />
      ) : (
        <Icon name="music-note" size={iconSize} color={colors.secondaryText} />
      )}
      <View
        pointerEvents="none"
        style={[styles.outline, {borderColor: colors.hairline, borderRadius}]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.art,
  },
  outline: {...StyleSheet.absoluteFill, borderWidth: 0.5},
});
