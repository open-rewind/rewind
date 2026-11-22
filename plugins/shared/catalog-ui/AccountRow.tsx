import {Image, Pressable, StyleSheet, View, type ImageSourcePropType} from 'react-native';
import Icon from '../rewind-ui/components/Icon';
import Text from '../rewind-ui/components/Text';
import icons from '../rewind-ui/theme/icons';

export default function AccountRow({
  title,
  detail,
  image,
  icon = icons.ACCOUNT,
  onPress,
}: {
  title: string;
  detail?: string;
  image?: ImageSourcePropType;
  icon?: string;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({pressed}) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.leading}>
        {image ? <Image source={image} style={styles.image} /> : <Icon name={icon} size={24} />}
      </View>
      <View style={styles.labels}>
        <Text style={styles.title}>{title}</Text>
        {detail && <Text style={styles.detail}>{detail}</Text>}
      </View>
      <Icon name={icons.CHEVRON_RIGHT} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    padding: 12,
    gap: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  pressed: {backgroundColor: 'rgba(255,255,255,0.16)'},
  leading: {width: 32, height: 32, alignItems: 'center', justifyContent: 'center'},
  image: {width: '100%', height: '100%', borderRadius: 16},
  labels: {flex: 1, gap: 4},
  title: {fontSize: 16, fontWeight: '600'},
  detail: {fontSize: 13, opacity: 0.72},
});
