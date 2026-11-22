// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {StyleSheet, TouchableNativeFeedback, View} from 'react-native';
import Icon from '../../rewind/src/components/Icon';
import Text from '../../rewind/src/components/Text';

export default function DrawerRow({
  title,
  icon,
  onPress,
}: {
  title: string;
  icon: string;
  onPress(): void;
}) {
  return (
    <TouchableNativeFeedback onPress={() => requestAnimationFrame(onPress)}>
      <View style={styles.row}>
        <Icon name={icon} size={20} style={styles.icon} />
        <Text style={styles.text}>{title}</Text>
      </View>
    </TouchableNativeFeedback>
  );
}

const styles = StyleSheet.create({
  row: {paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', height: 45},
  icon: {width: 25},
  text: {marginLeft: 10, fontSize: 15},
});
