import Text from '../../rewind-ui/components/Text';
import 'react';
import * as ReactNative from 'react-native';
import TouchableScale from '../../rewind-ui/components/TouchableScale';
import * as components from '../../rewind-ui/components/index';
import icons from '../../rewind-ui/theme/icons';
import locales from '../../rewind-ui/locales/index';
import type {Playlist} from '../../rewind-ui/storage/models';
const f = ReactNative.StyleSheet.create({
  header: {
    paddingHorizontal: 15,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginBottom: 15,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cover: {
    height: 100,
    width: 100,
    borderRadius: 50,
    borderWidth: 1,
    borderColor: '#fff',
  },
});
const SComponent = function ({
  left,
  right,
  onChangePlaylist,
  iLength,
  type,
  toggleType,
}: {
  left?: Playlist | null;
  right?: Playlist | null;
  onChangePlaylist(): void;
  iLength: number;
  type: 'intersection' | 'difference';
  toggleType(): void;
}) {
  return (
    <ReactNative.View style={f.header}>
      {left ? (
        <ReactNative.Image
          style={f.cover}
          source={{
            uri: left?.coverImgUrl,
          }}
        />
      ) : (
        <ReactNative.View style={[f.cover]} />
      )}
      <ReactNative.View
        style={{
          width: 80,
          alignItems: 'center',
        }}
      >
        <components.Icon
          name={type === 'intersection' ? icons.INTERSECTION : icons.DIFFERENCE}
          size={30}
          onPress={toggleType}
        />
        <Text
          style={{
            marginTop: 5,
          }}
        >{`${iLength} ${locales.SONG_COUNT}`}</Text>
      </ReactNative.View>
      <TouchableScale onPress={onChangePlaylist}>
        {right ? (
          <ReactNative.Image
            style={f.cover}
            source={{
              uri: right?.coverImgUrl,
            }}
          />
        ) : (
          <ReactNative.View style={[f.cover, f.center]}>
            <Text>{locales.NULL}</Text>
          </ReactNative.View>
        )}
      </TouchableScale>
    </ReactNative.View>
  );
};
export default SComponent;
