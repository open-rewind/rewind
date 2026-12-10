import {Image, Pressable, StyleSheet, View} from 'react-native';
import type {MusicComment} from '@openrewind/music';
import Text from '../../rewind-ui/components/Text';
import Selectable from '../../rewind-ui/components/Selectable';
import {useDisplayColors} from '../../rewind-ui/theme/useDisplayColors';
import Icon from '../../rewind-ui/components/Icon';
import time from '../../rewind-ui/utils/timeFormatter';

type OpenProfile = (page: NonNullable<MusicComment['authorPage']>) => void;
function Author({item, open, dark}: {item: MusicComment; open: OpenProfile; dark?: boolean}) {
  const colors = useDisplayColors(dark);
  const profile = item.authorPage;
  const content = (
    <>
      {item.avatar && <Image source={{uri: item.avatar}} style={styles.avatar} />}
      <View>
        <Text style={[styles.author, {color: colors.text}]}>{item.author}</Text>
        {item.timestampMs !== undefined && (
          <Text style={[styles.date, {color: colors.secondaryText}]}>
            {time.localeString(item.timestampMs)}
          </Text>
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
export default function CommentCard({
  item,
  open,
  dark,
  onLike,
}: {
  item: MusicComment;
  open: OpenProfile;
  dark?: boolean;
  onLike?: () => void;
}) {
  const colors = useDisplayColors(dark);
  return (
    <View style={[styles.card, {borderBottomColor: colors.hairline}]}>
      <View style={styles.header}>
        <View style={{flex: 1}}>
          <Author item={item} open={open} dark={dark} />
        </View>
        {onLike && item.id ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={item.liked ? '取消评论点赞' : '点赞评论'}
            accessibilityState={{selected: !!item.liked}}
            onPress={onLike}
            style={styles.like}
          >
            <Icon
              name={item.liked ? 'thumb-up' : 'thumb-up-outline'}
              size={16}
              color={item.liked ? colors.accent : colors.secondaryText}
            />
            {item.likes !== undefined && (
              <Text style={[styles.count, {color: colors.secondaryText}]}>{item.likes}</Text>
            )}
          </Pressable>
        ) : (
          item.likes !== undefined && (
            <Text style={[styles.count, {color: colors.secondaryText}]}>{item.likes} 赞</Text>
          )
        )}
      </View>
      <Selectable style={[styles.body, {color: colors.text}]}>{item.content}</Selectable>
      {item.replies?.map((reply, index) => (
        <View key={reply.id ?? index} style={[styles.reply, {backgroundColor: colors.bar}]}>
          <Author item={reply} open={open} dark={dark} />
          <Selectable style={[styles.body, {color: colors.text}]}>{reply.content}</Selectable>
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
  },
  header: {flexDirection: 'row', alignItems: 'center'},
  like: {
    minWidth: 44,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 5,
  },
  count: {fontVariant: ['tabular-nums'], fontSize: 12},
  reply: {marginLeft: 42, borderRadius: 12, padding: 10, gap: 5},
  byline: {flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44},
  avatar: {width: 32, height: 32, borderRadius: 16},
  author: {fontWeight: '600'},
  date: {fontSize: 12},
  body: {fontSize: 15, lineHeight: 22},
});
