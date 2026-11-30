import {StyleSheet, View} from 'react-native';
import Text from '../../../../src/host/shared/rewind-ui/components/Text';
import MediaRow from '../../../../src/host/shared/rewind-ui/components/MediaRow';
import {palette} from '../../../../src/host/shared/rewind-ui/theme/constants';
import {neteaseArtwork} from '../../../../src/host/shared/catalog-ui/services/netease/artwork';
import {extractFullInfo} from '../../../../src/host/shared/catalog-ui/services/trackInfo';
import {parseArtist} from '../../../../src/host/shared/rewind-ui/utils';
import type {MessagePayload} from './payload';

export default function MessageBubble({
  msg,
  data,
  time,
  outgoing,
  onAlbum,
  onMV,
  onSong,
}: {
  msg?: string | null;
  data: MessagePayload;
  time: string;
  outgoing: boolean;
  onAlbum(): void;
  onMV(): void;
  onSong(): void;
}) {
  const album = data.type === 2 ? data.album : undefined;
  const video = data.type === 7 ? data.mv : undefined;
  const song = data.type === 1 && data.song ? extractFullInfo(data.song) : undefined;
  return (
    <View
      style={[
        styles.group,
        outgoing && styles.outgoing,
        !!(album || video || song) && styles.withAttachment,
      ]}
    >
      <View style={[styles.bubble, outgoing && styles.outgoingBubble]}>
        {!!msg && (
          <Text selectable style={styles.message}>
            {msg}
          </Text>
        )}
        {album && (
          <MediaRow
            title={album.name ?? ''}
            subtitle={parseArtist(album.artists) ?? undefined}
            artwork={neteaseArtwork(album.picUrl, 200)}
            onPress={onAlbum}
          />
        )}
        {video && (
          <MediaRow
            title={video.name ?? ''}
            subtitle={video.artistName}
            artwork={neteaseArtwork(video.imgurl, 200)}
            onPress={onMV}
          />
        )}
        {song && (
          <MediaRow
            title={song.song ?? ''}
            subtitle={song.album || undefined}
            artwork={song.img}
            onPress={onSong}
          />
        )}
      </View>
      <Text style={styles.time}>{time}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {alignSelf: 'flex-start', maxWidth: '90%', gap: 4, alignItems: 'flex-start'},
  outgoing: {alignSelf: 'flex-end', alignItems: 'flex-end'},
  withAttachment: {width: '90%'},
  bubble: {
    alignSelf: 'stretch',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: palette.surface,
    gap: 4,
  },
  outgoingBubble: {backgroundColor: palette.elevated},
  message: {color: palette.text, fontSize: 15, lineHeight: 22},
  time: {color: palette.secondaryText, fontSize: 12, marginHorizontal: 4},
});
