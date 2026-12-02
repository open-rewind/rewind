import Text from '../../rewind-ui/components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../../rewind-ui/components/index';
import {palette} from '../../rewind-ui/theme/constants';
import {CollectionOverview, type CollectionArtwork} from '../CollectionHeader';
import icons from '../../rewind-ui/theme/icons';
import * as trackInfo from '../services/trackInfo';
import * as reactNativePopupMenu from 'react-native-popup-menu';
import type {TrackFields} from '../services/track';
import type {Provider} from '../services/providers';
import type {Playlist} from '../../rewind-ui/storage/models';
interface Props {
  colors: CollectionArtwork;
  name?: string;
  api?: Provider;
  trackCount?: number;
  heartMode?: boolean;
  heartPending?: boolean;
  heartDisabled?: boolean;
  subscribePending?: boolean;
  coverImgUrl?: string;
  creator?: Playlist['creator'];
  lastPlayedSong?: TrackFields | null;
  orderText?: string;
  showRestore?: boolean;
  subscribed?: boolean;
  isCreatedByMe?: boolean;
  disabledLastPlayedSong?: boolean;
  onRestore?(): void;
  onSubscribe?(): void;
  savePic?(): void;
  onSortText?(): void;
  onHeartMode?(): void;
  onSort?(): void;
  onMult?(): void;
  onPlay?(): void;
  onInsert?(): void;
  onWebview?(): void;
  onUser?(): void;
  onCopy?(): void;
  onOpenUrl?(): void;
  onShare?(): void;
}
const I = function ({
  onWebview,
  onOpenUrl,
  onCopy,
  onShare,
}: Pick<Props, 'onWebview' | 'onOpenUrl' | 'onCopy' | 'onShare'>) {
  return (
    <reactNativePopupMenu.Menu>
      <reactNativePopupMenu.MenuTrigger
        accessibilityLabel="更多歌单操作"
        accessibilityRole="button"
        customStyles={{
          triggerWrapper: {
            alignItems: 'center',
            justifyContent: 'center',
          },
          TriggerTouchableComponent: ReactNative.TouchableOpacity,
        }}
      >
        <components.IconButton
          accessibilityLabel="更多"
          name={icons.MENU_OPEN}
          size={25}
          disabled={true}
        />
      </reactNativePopupMenu.MenuTrigger>
      <reactNativePopupMenu.MenuOptions
        customStyles={{
          optionsWrapper: {
            backgroundColor: palette.elevated,
            borderRadius: 12,
            padding: 8,
            flex: 0,
            justifyContent: 'center',
            alignItems: 'center',
            flexDirection: 'column',
          },
          OptionTouchableComponent: ReactNative.TouchableOpacity,
        }}
        optionsContainerStyle={{
          elevation: 0,
          borderRadius: 16,
          flex: 0,
          width: 'auto',
        }}
      >
        <reactNativePopupMenu.MenuOption onSelect={onCopy}>
          <Text>复制链接</Text>
          <components.Icon
            name={icons.CONTENT_COPY}
            style={{
              margin: 2,
            }}
            size={23}
          />
        </reactNativePopupMenu.MenuOption>
        <reactNativePopupMenu.MenuOption onSelect={onOpenUrl}>
          <Text>打开链接</Text>
          <components.Icon
            name={icons.LINK_VARIANT}
            style={{
              margin: 2,
            }}
            size={25}
          />
        </reactNativePopupMenu.MenuOption>
        <reactNativePopupMenu.MenuOption onSelect={onWebview}>
          <Text>网页查看</Text>
          <components.Icon
            name={icons.WEB}
            style={{
              margin: 2,
            }}
            size={25}
          />
        </reactNativePopupMenu.MenuOption>
        <reactNativePopupMenu.MenuOption onSelect={onShare}>
          <Text>分享</Text>
          <components.Icon
            name={icons.SHARE_VARIANT_OUTLINE}
            style={{
              margin: 2,
            }}
            size={25}
          />
        </reactNativePopupMenu.MenuOption>
      </reactNativePopupMenu.MenuOptions>
    </reactNativePopupMenu.Menu>
  );
};
class PlaylistForeground extends React.PureComponent<Props> {
  render() {
    const props = this.props;
    const {
      coverImgUrl,
      onRestore,
      showRestore,
      subscribed,
      onSubscribe,
      savePic,
      orderText,
      onSortText,
    } = props;
    const {
      onHeartMode,
      onSort,
      onMult,
      isCreatedByMe,
      lastPlayedSong,
      onPlay,
      onInsert,
      onWebview,
      creator,
      onUser,
      disabledLastPlayedSong,
      onCopy,
      onOpenUrl,
      onShare,
    } = props;
    const subtitle = [
      props.api === 'netEase' ? '网易云音乐' : props.api === 'qqMusic' ? 'QQ 音乐' : undefined,
      props.trackCount == null ? undefined : `${props.trackCount} 首`,
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <CollectionOverview
        colors={props.colors}
        artwork={coverImgUrl}
        title={props.name}
        byline={
          creator?.nickname && (
            <Text onPress={onUser} accessibilityRole={onUser ? 'button' : undefined}>
              {creator.nickname}
            </Text>
          )
        }
        subtitle={subtitle}
        onArtworkPress={coverImgUrl ? savePic : undefined}
      >
        {!disabledLastPlayedSong && onPlay && (
          <ReactNative.View style={C.playback}>
            <ReactNative.Pressable
              accessibilityRole="button"
              onPress={onPlay}
              style={({pressed}) => [C.play, pressed && C.pressed]}
            >
              <components.Icon name={icons.PLAY} size={22} color={palette.onAccent} />
              <Text style={C.playLabel}>{lastPlayedSong ? '继续播放' : '播放全部'}</Text>
            </ReactNative.Pressable>
            {lastPlayedSong && onInsert && (
              <ReactNative.Pressable
                accessibilityRole="button"
                accessibilityLabel="将上次播放的歌曲设为下一首"
                onPress={onInsert}
                style={({pressed}) => [C.resumeAction, pressed && C.pressed]}
              >
                <components.Icon name={icons.PLAYLIST_PLUS} size={22} color={palette.text} />
              </ReactNative.Pressable>
            )}
          </ReactNative.View>
        )}
        {!disabledLastPlayedSong && lastPlayedSong && (
          <Text style={C.caption}>{trackInfo.extractBasicInfo(lastPlayedSong).song}</Text>
        )}
        <ReactNative.View style={C.extraBtnCon}>
          {onSort && (
            <components.IconButton
              accessibilityLabel="排序"
              name={icons.SORT_VARIANT}
              size={25}
              onPress={onSort}
            />
          )}
          {showRestore && (
            <components.IconButton
              accessibilityLabel="恢复顺序"
              name={icons.BACKUP_RESTORE}
              onPress={onRestore}
              size={25}
            />
          )}
          {onHeartMode && isCreatedByMe && (
            <components.IconButton
              accessibilityLabel="心动模式"
              name={icons.HEART_PULSE}
              size={25}
              onPress={onHeartMode}
              busy={props.heartPending}
              disabled={props.heartDisabled}
            />
          )}
          {!isCreatedByMe && onSubscribe && (
            <components.IconButton
              accessibilityLabel={subscribed ? '取消收藏歌单' : '收藏歌单'}
              name={subscribed ? icons.PLAYLIST_REMOVE : icons.PLAYLIST_PLUS}
              size={25}
              onPress={onSubscribe}
              busy={props.subscribePending}
            />
          )}
          {onMult && (
            <components.IconButton
              accessibilityLabel="多选歌曲"
              name={icons.CHECKBOX_MULTIPLE_MARKED_CIRCLE_OUTLINE}
              size={25}
              onPress={onMult}
            />
          )}
          {onWebview && (
            <I onWebview={onWebview} onCopy={onCopy} onOpenUrl={onOpenUrl} onShare={onShare} />
          )}
        </ReactNative.View>
        {!!orderText && (
          <Text onPress={onSortText} style={C.caption}>
            {orderText}
          </Text>
        )}
      </CollectionOverview>
    );
  }
}
export default PlaylistForeground;
const C = ReactNative.StyleSheet.create({
  extraBtnCon: {
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  playback: {flexDirection: 'row', gap: 10, marginTop: 6, width: '100%', maxWidth: 360},
  play: {
    flex: 1,
    minHeight: 48,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: palette.accent,
  },
  playLabel: {flexShrink: 1, color: palette.onAccent, fontSize: 16, fontWeight: '700'},
  resumeAction: {
    width: 48,
    minHeight: 48,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.surface,
  },
  caption: {color: palette.secondaryText, fontSize: 13, textAlign: 'center'},
  pressed: {opacity: 0.75},
});
