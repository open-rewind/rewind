import {themedStyles, useDisplayColors} from '../../rewind-ui/theme/useDisplayColors';
import {playTracks} from '../../rewind-ui/player/commands';
import {showTrackDetails} from '../../rewind-ui/modals/commands';
import SongRow from '../../rewind-ui/features/tracks/SongRow';
import Text from '../../rewind-ui/components/Text';
import 'react';
import * as ReactNative from 'react-native';
import TouchableScale from '../../rewind-ui/components/TouchableScale';
import Artwork from '../../rewind-ui/components/Artwork';
import MediaRow from '../../rewind-ui/components/MediaRow';
import * as components from '../../rewind-ui/components/index';
import icons from '../../rewind-ui/theme/icons';
import locales from '../../rewind-ui/locales/index';
import * as utils from '../../rewind-ui/utils/index';
import * as trackInfo from '../services/trackInfo';
import {neteaseArtwork} from '../services/netease/artwork';
import type {responses} from '../services/netease/responses';
import type * as z from 'zod/mini';
import type {TrackFields} from '../services/track';
export type NewWork = NonNullable<
  z.output<typeof responses.sub_new_songs>['data']
>['newWorks'][number];
const GComponent = function (item: TrackFields, t: number) {
  const a = trackInfo.extractFullInfo(item);
  return (
    <SongRow
      key={t}
      index={null}
      img={a.img}
      showArtwork
      song={a.song}
      singer={utils.timeFormatter.parseTime(item.dt! / 1000)}
      album={a.album}
      alias={a.alias}
      containerStyle={{
        paddingHorizontal: 0,
      }}
      onPress={function () {
        return playTracks({song: item, tracks: [item], index: 0, api: 'netEase', type: 'insert'});
      }}
      detail={function () {
        return showTrackDetails({song: item, index: t, api: 'netEase'});
      }}
    />
  );
};
const PComponent = ({item, onAlbum}: {item: NewWork; onAlbum(): void}) => {
  const {blockTitle, songLists} = item;
  const duration = songLists.reduce((total, song) => total + (song.dt ?? 0), 0);
  const subtitle = `${songLists.length} ${locales.SONG_COUNT} · ${utils.timeFormatter.parseTime(duration / 1000)}`;
  return (
    <MediaRow
      title={blockTitle.resourceName}
      subtitle={subtitle}
      artwork={trackInfo.extractFullInfo(songLists[0]).img}
      onMorePress={onAlbum}
      moreLabel={locales.ALBUM}
      moreIcon={icons.ALBUM}
      onPress={function () {
        return playTracks({
          song: songLists[0],
          tracks: songLists,
          index: 0,
          api: 'netEase',
          type: songLists.length > 1 ? undefined : 'insert',
        });
      }}
    />
  );
};
const resolveEStyles = themedStyles((themeColors) =>
  ReactNative.StyleSheet.create({
    container: {
      padding: 12,
      marginBottom: 10,
      borderRadius: 12,
      backgroundColor: themeColors.bar,
    },
    avatarCon: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    avatar: {
      height: 40,
      width: 40,
      borderRadius: 20,
      marginRight: 10,
    },
    songsCon: {paddingTop: 6},
    subtitle: {color: themeColors.secondaryText, fontSize: 13},
  }),
);
const HComponent = function ({
  item,
  onAlbum,
  onArtist,
}: {
  item: NewWork;
  onAlbum(): void;
  onArtist(): void;
}) {
  const themeColors = useDisplayColors();
  const E = resolveEStyles(themeColors);

  const {blockType, blockTitle} = item;
  const releaseType = blockType === 'song' ? locales.ARTIST_SONGS : locales.ARTIST_ALBUM;
  return (
    <ReactNative.View style={E.container}>
      <ReactNative.View style={E.avatarCon}>
        <TouchableScale
          onPress={onArtist}
          accessibilityLabel={blockTitle.artistName}
          accessibilityRole="button"
        >
          <Artwork style={E.avatar} uri={neteaseArtwork(blockTitle.imgUrl, 100)} />
        </TouchableScale>
        <ReactNative.View>
          <components.Title
            style={{
              fontSize: 15,
            }}
          >
            {blockTitle.artistName}
          </components.Title>
          <Text style={E.subtitle}>{`${locales.PUBLISHED}${releaseType?.toLowerCase()}`}</Text>
        </ReactNative.View>
      </ReactNative.View>
      <ReactNative.View style={E.songsCon}>
        {blockType === 'song'
          ? item.songLists.map(GComponent)
          : PComponent({
              item,
              onAlbum,
            })}
      </ReactNative.View>
    </ReactNative.View>
  );
};
export default HComponent;
