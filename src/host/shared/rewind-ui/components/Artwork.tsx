// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useState} from 'react';
import {Image, StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import Icon from './Icon';
import {palette} from '../theme/constants';

export default function Artwork({
  uri,
  style,
  iconSize = 22,
}: {
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
  iconSize?: number;
}) {
  const [failedUri, setFailedUri] = useState<string>();
  return (
    <View style={[styles.surface, style]} importantForAccessibility="no-hide-descendants">
      {uri && uri !== failedUri ? (
        <Image source={{uri}} style={StyleSheet.absoluteFill} onError={() => setFailedUri(uri)} />
      ) : (
        <Icon name="music-note" size={iconSize} color={palette.secondaryText} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: palette.elevated,
  },
});
