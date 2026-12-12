import {themedStyles, useDisplayColors} from '../../theme/useDisplayColors';
import type {DisplayColors} from '../../theme/artworkColors';
import {DisplayThemeContext} from '@openrewind/core';
import {showTrackActions} from '../../modals/commands';
import Text from '../../components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import TouchableScale from '../../components/TouchableScale';
import Icon from '../../components/Icon';
import Artwork from '../../components/Artwork';
import * as constants from '../../theme/constants';
import icons from '../../theme/icons';
import locales from '../../locales';
import * as utils from '../../utils/index';
import type {Artist, TrackFields} from '../../../catalog-ui/services/track';
interface SongRowProps {
  onPress?: () => void;
  onLongPress?: () => void;
  songItem?: TrackFields;
  img?: string | null;
  showArtwork?: boolean;
  index?: number | null;
  song?: string;
  album?: string;
  singer?: string | Artist[] | null;
  detail?: () => void;
  onMV?: () => void;
  showMV?: boolean;
  textStyle?: ReactNative.StyleProp<ReactNative.ViewStyle>;
  playing?: boolean;
  addToQueue?: () => void;
  containerStyle?: ReactNative.StyleProp<ReactNative.ViewStyle>;
  deleteBtn?: () => void;
  isExist?: boolean;
  alias?: string;
  isChecked?: boolean;
  disabled?: boolean;
  showRank?: boolean;
  lastRank?: number;
  round?: boolean;
}
class SongRow extends React.PureComponent<SongRowProps> {
  static contextType = DisplayThemeContext;

  handleOnPress = () => {
    requestAnimationFrame(() => {
      this.props.onPress?.();
    });
  };
  onLongPress = () => {
    if (this.props.onLongPress) {
      this.props.onLongPress();
      return;
    }
    const songItem = this.props.songItem;
    if (songItem) {
      showTrackActions({
        item: songItem,
      });
    }
  };
  state = {
    singer: null,
    song: '',
    album: '',
  };
  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const T = resolveTStyles(themeColors);

    const {
      img,
      showArtwork,
      index,
      song,
      album,
      singer,
      detail,
      onMV,
      showMV,
      textStyle,
      playing,
      addToQueue,
      containerStyle,
      deleteBtn,
      isExist,
      alias,
      isChecked,
      disabled,
      showRank = false,
      lastRank,
    } = this.props;
    const singers = singer && utils.parseArtist(singer);
    return (
      <ReactNative.TouchableNativeFeedback
        disabled={disabled}
        onPress={this.handleOnPress}
        onLongPress={this.onLongPress}
        accessibilityRole="button"
        accessibilityLabel={[song, singers, album].filter(Boolean).join(' · ')}
        accessibilityActions={detail ? [{name: 'more', label: locales.MORE_ACTIONS}] : undefined}
        onAccessibilityAction={({nativeEvent}) => {
          if (nativeEvent.actionName === 'more') detail?.();
        }}
      >
        <ReactNative.View style={[T.container, containerStyle]}>
          {isChecked === true && (
            <ReactNative.View
              style={{
                width: 5,
                height: '100%',
                backgroundColor: constants.COLORS.secondary,
                borderRadius: 1,
              }}
            />
          )}
          {showArtwork ? (
            <Artwork uri={img} style={T.artwork} />
          ) : (
            b({
              img,
              addToQueue,
              themeColors,
            })
          )}
          {!showArtwork &&
            p({
              index,
              img,
              addToQueue,
              playing,
              showRank,
              lastRank,
              themeColors,
            })}
          {I({
            textStyle,
            song,
            playing,
            alias,
            isExist,
            singers,
            album,
            themeColors,
          })}
          {showMV && onMV ? <E onPress={onMV} /> : null}
          {detail
            ? React.createElement(h, {
                onPress: detail,
                style: T.next,
                label: [song, locales.MORE_ACTIONS].filter(Boolean).join(' · '),
              })
            : null}
          {deleteBtn
            ? React.createElement(h, {
                name: icons.WINDOW_CLOSE,
                size: 20,
                onPress: deleteBtn,
                style: T.delete,
              })
            : null}
        </ReactNative.View>
      </ReactNative.TouchableNativeFeedback>
    );
  }
}
const E = function ({onPress}: Pick<SongRowProps, 'onPress'>) {
  const themeColors = useDisplayColors();
  const T = resolveTStyles(themeColors);

  return (
    <ReactNative.TouchableOpacity
      onPress={onPress}
      style={{
        height: '100%',
        paddingLeft: 10,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={icons.PLAY} size={12} style={T.mv} />
    </ReactNative.TouchableOpacity>
  );
};
const h = function ({
  style,
  onPress,
  name,
  size,
  label,
}: {
  style?: ReactNative.StyleProp<ReactNative.ViewStyle>;
  onPress?: () => void;
  name?: string;
  size?: number;
  label?: string;
}) {
  return (
    <TouchableScale
      onPress={onPress}
      activeScale={0.7}
      accessibilityRole="button"
      accessibilityLabel={
        label ?? (name === icons.WINDOW_CLOSE ? '移除歌曲' : locales.MORE_ACTIONS)
      }
    >
      <ReactNative.View style={style}>
        <Icon name={name || icons.DOTS_VERTICAL} size={size || 20} />
      </ReactNative.View>
    </TouchableScale>
  );
};
const y = ({
  showRank,
  lastRank,
  index,
  themeColors,
}: Pick<SongRowProps, 'showRank' | 'lastRank' | 'index'> & {themeColors: DisplayColors}) => {
  const T = resolveTStyles(themeColors);

  if (showRank) {
    let l: string | number = '';
    let s;
    if (lastRank || lastRank === 0) {
      const o = lastRank - (index ?? 0);
      if (o === 0) {
        s = icons.TRENDING_NEUTRAL;
      } else {
        s = o > 0 ? icons.TRENDING_UP : icons.TRENDING_DOWN;
        l = Math.abs(o);
      }
    } else {
      s = icons.NEW_BOX;
    }
    return (
      <ReactNative.View
        style={{
          alignItems: 'center',
        }}
      >
        {s ? <Icon name={s} size={15} /> : null}
        {l ? <Text style={T.rank}>{l}</Text> : null}
      </ReactNative.View>
    );
  }
};
const b = ({
  img,
  addToQueue,
  themeColors,
}: Pick<SongRowProps, 'img' | 'addToQueue'> & {themeColors: DisplayColors}) => {
  const T = resolveTStyles(themeColors);

  if (img) {
    return (
      <TouchableScale onPress={addToQueue}>
        <ReactNative.View style={T.key}>
          <ReactNative.Image
            resizeMethod="resize"
            style={[T.img]}
            source={{
              uri: img,
            }}
          />
        </ReactNative.View>
      </TouchableScale>
    );
  }
};
const p = ({
  index,
  img,
  addToQueue,
  playing,
  showRank,
  lastRank,
  themeColors,
}: Pick<SongRowProps, 'index' | 'img' | 'addToQueue' | 'playing' | 'showRank' | 'lastRank'> & {
  themeColors: DisplayColors;
}) => {
  const T = resolveTStyles(themeColors);

  if (index !== null && !img) {
    return (
      <ReactNative.TouchableOpacity onPress={addToQueue}>
        <ReactNative.View style={T.index}>
          {playing ? (
            <Icon name={icons.PLAY} size={18} color={themeColors.accent} />
          ) : (
            <Text style={[T.song, T.indexText]}>{1 + (0 | (index ?? 0))}</Text>
          )}
          {y({
            showRank,
            lastRank,
            index,
            themeColors,
          })}
        </ReactNative.View>
      </ReactNative.TouchableOpacity>
    );
  }
};
const I = ({
  textStyle,
  song,
  playing,
  alias,
  isExist,
  singers,
  album,
  themeColors,
}: Pick<SongRowProps, 'textStyle' | 'song' | 'playing' | 'alias' | 'isExist' | 'album'> & {
  singers?: string | null;
  themeColors: DisplayColors;
}) => {
  const T = resolveTStyles(themeColors);
  return (
    <ReactNative.View style={[T.textCon, textStyle]}>
      <Text numberOfLines={1} style={[T.song, playing && T.playing]}>
        {song}
        {alias && (
          <Text style={T.alias}>
            {' ('}
            {alias}
            {')'}
          </Text>
        )}
      </Text>
      <ReactNative.View
        style={{
          flexDirection: 'row',
        }}
      >
        {isExist ? (
          <ReactNative.View>
            <Icon
              name={icons.CHECK_CIRCLE}
              size={15}
              style={{
                marginRight: 3,
              }}
            />
          </ReactNative.View>
        ) : null}
        {(singers || album) && (
          <Text numberOfLines={1} style={[T.singer]}>
            {[singers, album].filter(Boolean).join(' · ')}
          </Text>
        )}
      </ReactNative.View>
    </ReactNative.View>
  );
};
const resolveTStyles = themedStyles((themeColors) =>
  ReactNative.StyleSheet.create({
    container: {
      height: constants.ITEM_HEIGHT,
      width: '100%',
      alignItems: 'center',
      flexDirection: 'row',
      paddingHorizontal: 20,
    },
    img: {
      width: 46,
      height: 46,
      borderRadius: 7,
    },
    artwork: {width: 46, height: 46, borderRadius: 7, marginRight: 12},
    textCon: {
      flex: 1,
      gap: 3,
    },
    song: {
      color: themeColors.text,
      fontSize: 16,
      fontWeight: '600',
    },
    playing: {color: themeColors.accent},
    alias: {
      fontSize: 13,
      color: themeColors.secondaryText,
    },
    singer: {
      color: themeColors.secondaryText,
      fontSize: 13,
      flexShrink: 1,
    },
    key: {
      width: 58,
      height: constants.ITEM_HEIGHT,
      alignItems: 'flex-start',
      justifyContent: 'center',
    },
    index: {
      width: 36,
      height: constants.ITEM_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
      opacity: 0.8,
    },
    indexText: {
      color: themeColors.secondaryText,
      fontSize: 14,
      fontWeight: '400',
      fontVariant: ['tabular-nums'],
    },
    next: {
      height: constants.ITEM_HEIGHT,
      width: 48,
      alignItems: 'center',
      justifyContent: 'center',
    },
    delete: {
      height: constants.ITEM_HEIGHT,
      width: 50,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mv: {
      height: 15,
      width: 20,
      alignItems: 'center',
      justifyContent: 'center',
      alignSelf: 'center',
      borderRadius: 5,
      borderWidth: 1,
      borderColor: constants.COLORS.secondary,
      opacity: 0.8,
    },
    rank: {
      fontSize: 9,
    },
  }),
);
export default SongRow;
