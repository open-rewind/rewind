import {Image, Pressable, StyleSheet, View} from 'react-native';
import type {MusicComment} from '@openrewind/music';
import Text from '../../rewind-ui/components/Text';
import Selectable from '../../rewind-ui/components/Selectable';
import {palette} from '../../rewind-ui/theme/constants';
import time from '../../rewind-ui/utils/timeFormatter';

type OpenProfile = (page: NonNullable<MusicComment['authorPage']>) => void;
function Author({item, open}: {item: MusicComment; open: OpenProfile}) {
  const profile = item.authorPage;
  const content = (
    <>
      {item.avatar && <Image source={{uri: item.avatar}} style={styles.avatar} />}
      <View>
        <Text style={styles.author}>{item.author}</Text>
        {item.timestampMs !== undefined && (
          <Text style={styles.date}>{time.localeString(item.timestampMs)}</Text>
        )}
      </View>
    </>
  );
  return profile ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.author ? item.author + '的资料' : '用户资料'}
      style={styles.byline}
      onPress={() => open(profile)}
    >
      {content}
    </Pressable>
  ) : (
    <View style={styles.byline}>{content}</View>
  );
}
export default function CommentCard({item, open}: {item: MusicComment; open: OpenProfile}) {
  return (
    <View style={styles.card}>
      <Author item={item} open={open} />
      <Selectable style={styles.body}>{item.content}</Selectable>
      {item.replies?.map((reply, index) => (
        <View key={reply.id ?? index} style={styles.reply}>
          <Author item={reply} open={open} />
          <Selectable style={styles.body}>{reply.content}</Selectable>
        </View>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  card: {
    marginHorizontal: 20,
    gap: 6,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.border,
  },
  reply: {marginLeft: 42, backgroundColor: palette.surface, borderRadius: 12, padding: 10, gap: 5},
  byline: {flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44},
  avatar: {width: 32, height: 32, borderRadius: 16},
  author: {fontWeight: '600', color: palette.text},
  date: {color: palette.secondaryText, fontSize: 12},
  body: {fontSize: 15, lineHeight: 22, color: palette.text},
});
