// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Image, StyleSheet, View} from 'react-native';
import rewind from '../../../../android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png';
import appleMusic from '../../../../plugins/apple-music/ui/apple-music.png';
import netease from '../../../../plugins/netease/ui/netease.png';
import qqmusic from '../../../../plugins/qqmusic/ui/qqmusic.png';
import Icon from '../rewind-ui/components/Icon';
import Text from '../rewind-ui/components/Text';
import {displayColors} from '../rewind-ui/theme/artworkColors';
import {useDisplayColors} from '../rewind-ui/theme/useDisplayColors';
import {sourceIds} from './services/sourceIds';

const logos: Record<string, {asset: string; light?: string; dark?: string} | undefined> = {
  [sourceIds.local]: {asset: rewind},
  'org.openrewind.apple-music': {asset: appleMusic},
  [sourceIds.netEase]: {asset: netease, light: '#b82033', dark: '#ffa0a8'},
  [sourceIds.qqMusic]: {asset: qqmusic, light: '#087451', dark: '#66d4a1'},
};

export default function SourceMark({
  id,
  name,
  size = 22,
}: {
  id: string;
  name: string;
  size?: number;
}) {
  const colors = useDisplayColors();
  const light = colors.page === displayColors(true).page;
  const logo = logos[id];
  return (
    <View
      style={[styles.mark, {width: size, height: size}]}
      importantForAccessibility="no-hide-descendants"
    >
      {id === '' ? (
        <Icon name="layers-outline" color={colors.text} size={size} />
      ) : id === sourceIds.local && name !== '回听' ? (
        <Icon name="cellphone" color={colors.text} size={size} />
      ) : logo ? (
        <Image
          source={typeof logo.asset === 'string' ? {uri: logo.asset} : logo.asset}
          style={{width: size, height: size, tintColor: light ? logo.light : logo.dark}}
        />
      ) : (
        <Text
          style={[styles.initial, {color: colors.text, fontSize: size / 2}]}
          allowFontScaling={false}
          numberOfLines={1}
        >
          {Array.from(name.trim()).slice(0, 2).join('')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {flexShrink: 0, alignItems: 'center', justifyContent: 'center'},
  initial: {fontWeight: '700'},
});
