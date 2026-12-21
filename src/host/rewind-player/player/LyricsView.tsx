import {useEffect, useState, useSyncExternalStore} from 'react';
import {nextLyricBoundary} from './lyricPosition';
import locales from '../../shared/rewind-ui/locales';
import {ActivityIndicator, Animated, Pressable, StyleSheet, Text, View} from 'react-native';
import LyricLine, {type LyricLineProps} from './LyricLine';
import type {PlayerState} from '../../shared/rewind-ui/player/types';
import type {PlaybackPosition} from './PlayerPresentation';

type Props = Omit<LyricLineProps, 'currentTime' | 'getIndex' | 'fontSize'> & {
  position: PlaybackPosition;
  animatedOpacity: Animated.Value;
  lyricFontSize: number;
  getLyricIndex: LyricLineProps['getIndex'];
  matchedSource?: string;
  notice?: PlayerState['lyricNotice'];
  loadLyrics(provider?: 'lrclib'): void;
};

function PositionedLyrics({position, ...props}: LyricLineProps & {position: PlaybackPosition}) {
  const seconds = useSyncExternalStore(position.subscribe, position.snapshot);
  const [preview, setPreview] = useState<{anchor: number; time: number}>();
  const playing = props.playState === 'playing';
  useEffect(() => {
    const rows = props.lyric;
    setPreview(undefined);
    if (!playing || !rows?.length) return;
    const anchor = Math.round(seconds * 1000);
    const start = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    // 在两次原生进度之间按字词边界唤醒，原生时钟停更时停止外推。
    function schedule(now: number) {
      const next = nextLyricBoundary(rows!, now);
      if (next == null || next - anchor > 500) return;
      timer = setTimeout(() => {
        const time = Math.max(next, anchor + Math.min(500, Date.now() - start));
        setPreview({anchor: seconds, time: time / 1000});
        schedule(time);
      }, next - now);
    }
    schedule(anchor);
    return () => clearTimeout(timer);
  }, [seconds, playing, props.lyric]);
  const time = playing && preview?.anchor === seconds ? preview.time : seconds;
  return <LyricLine {...props} currentTime={time} />;
}

export default function LyricsView({
  position,
  animatedOpacity,
  lyricFontSize,
  getLyricIndex,
  matchedSource,
  notice,
  loadLyrics,
  ...props
}: Props) {
  if (!props.lyric?.length)
    return (
      <View style={[styles.stage, {alignItems: 'center', justifyContent: 'center', gap: 16}]}>
        {props.lyric === null ? (
          <ActivityIndicator color="#fff" accessibilityLabel="正在加载歌词" />
        ) : (
          <>
            {notice !== 'request' && (
              <Text style={{color: '#ffffffd9', fontSize: 16}} accessibilityLiveRegion="polite">
                {notice === 'network'
                  ? '网络连接失败'
                  : notice === 'error' || notice === 'lrclib-error'
                    ? '歌词加载失败'
                    : '暂无歌词'}
              </Text>
            )}
            {notice && notice !== 'lrclib-error' && (
              <LyricTool
                label={notice === 'request' ? '查找在线歌词' : '重试加载歌词'}
                text={notice === 'request' ? '查找在线歌词' : '重试'}
                run={() => loadLyrics()}
              />
            )}
            <LyricTool
              label={locales.SEARCH_LRCLIB}
              text={locales.SEARCH_LRCLIB}
              run={() => loadLyrics('lrclib')}
            />
          </>
        )}
      </View>
    );
  return (
    <Animated.View collapsable={false} style={[styles.stage, {opacity: animatedOpacity}]}>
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
          <View style={styles.button}>
            <Text numberOfLines={1} style={styles.label}>
              歌词 · {matchedSource}
            </Text>
          </View>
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
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: '#ffffff14',
  },
  selected: {backgroundColor: '#ffffff38'},
  label: {color: '#fff', fontWeight: '600', fontSize: 13},
});
