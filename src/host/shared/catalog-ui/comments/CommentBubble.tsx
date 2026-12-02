import {Image, StyleSheet, View} from 'react-native';
import {findAll} from 'highlight-words-core';
import Selectable from '../../rewind-ui/components/Selectable';
import Text from '../../rewind-ui/components/Text';
import {palette} from '../../rewind-ui/theme/constants';
import type {MusicComment} from '@openrewind/music';
import timeFormatter from '../../rewind-ui/utils/timeFormatter';

export default function CommentBubble({
  item,
  title,
  replied,
}: {
  item: MusicComment;
  title?: string;
  replied?: boolean;
}) {
  const {content, avatar: userAvatar, author: userName, timestampMs} = item;
  const time = timestampMs === undefined ? undefined : timeFormatter.localeString(timestampMs);
  const chunks = title
    ? findAll({textToHighlight: content, searchWords: [title], autoEscape: true})
    : [];
  return (
    <View style={[styles.comment, replied && styles.reply]}>
      <View style={styles.author}>
        {userAvatar && <Image source={{uri: userAvatar}} style={styles.avatar} />}
        <View style={styles.details}>
          <Text numberOfLines={1} style={styles.name}>
            {userName}
          </Text>
          {time && <Text style={styles.time}>{time}</Text>}
        </View>
      </View>
      <Selectable style={styles.content}>
        {chunks.length
          ? chunks.map(({start, end, highlight}) =>
              highlight ? (
                <Text key={start} style={styles.highlight}>
                  {content.slice(start, end)}
                </Text>
              ) : (
                content.slice(start, end)
              ),
            )
          : content}
      </Selectable>
    </View>
  );
}

const styles = StyleSheet.create({
  comment: {
    padding: 16,
    gap: 10,
    borderRadius: 16,
    backgroundColor: palette.surface,
  },
  reply: {marginLeft: 16, marginTop: 8},
  author: {flexDirection: 'row', alignItems: 'center', gap: 8},
  details: {flex: 1, gap: 2},
  avatar: {width: 32, height: 32, borderRadius: 16},
  name: {color: palette.text, fontSize: 14, fontWeight: '600'},
  time: {color: palette.secondaryText, fontSize: 12},
  content: {color: palette.text, fontSize: 15, lineHeight: 23},
  highlight: {color: palette.accent, fontWeight: '700'},
});
