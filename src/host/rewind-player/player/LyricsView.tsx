import {useSyncExternalStore} from 'react';
import {Animated, Pressable, StyleSheet, Text, View} from 'react-native';
import LyricLine, {type LyricLineProps} from './LyricLine';
import type {PlaybackPosition} from './PlayerPresentation';

type Props = Omit<LyricLineProps, 'currentTime' | 'getIndex' | 'fontSize'> & {
  position: PlaybackPosition;
  animatedOpacity: Animated.Value;
  lyricFontSize: number;
  getLyricIndex: LyricLineProps['getIndex'];
  matchedSource?: string;
  onSource?: () => void;
};

function PositionedLyrics({position, ...props}: LyricLineProps & {position: PlaybackPosition}) {
  const seconds = useSyncExternalStore(position.subscribe, position.snapshot);
  return <LyricLine {...props} currentTime={seconds} />;
}

export default function LyricsView({
  position,
  animatedOpacity,
  lyricFontSize,
  getLyricIndex,
  matchedSource,
  onSource,
  ...props
}: Props) {
  return (
    <Animated.View style={[styles.stage, {opacity: animatedOpacity}]}>
      <View style={styles.lines}>
        <PositionedLyrics
          {...props}
          position={position}
          currentTime={0}
          fontSize={lyricFontSize}
          getIndex={getLyricIndex}
        />
      </View>
      <View style={styles.tools}>
        {props.hasTrans && (
          <LyricTool
            label="歌词翻译"
            text="译"
            selected={props.showTrans}
            run={props.changeShowTrans}
          />
        )}
        <LyricTool
          label="减小歌词字号"
          text="A−"
          disabled={lyricFontSize <= 1}
          run={() => props.changeFontSize(lyricFontSize - 1)}
        />
        <LyricTool
          label="增大歌词字号"
          text="A+"
          disabled={lyricFontSize >= 36}
          run={() => props.changeFontSize(lyricFontSize + 1)}
        />
        {matchedSource && (
          <LyricTool
            label={'切换歌词来源，当前匹配自' + matchedSource}
            text={'匹配自 ' + matchedSource}
            run={onSource}
          />
        )}
      </View>
    </Animated.View>
  );
}

function LyricTool({
  label,
  text,
  run,
  selected,
  disabled,
}: {
  label: string;
  text: string;
  run?: () => void;
  selected?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={run ? 'button' : 'text'}
      accessibilityLabel={label}
      accessibilityState={{selected, disabled}}
      disabled={disabled || !run}
      onPress={run}
      style={[styles.button, selected && styles.selected, disabled && {opacity: 0.4}]}
    >
      <Text numberOfLines={1} style={styles.label}>
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stage: {flex: 1, width: '100%'},
  lines: {flex: 1, minHeight: 0},
  tools: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingHorizontal: 16,
  },
  button: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: '#ffffff14',
  },
  selected: {backgroundColor: '#ffffff38'},
  label: {color: '#fff', fontWeight: '600', fontSize: 13},
});
