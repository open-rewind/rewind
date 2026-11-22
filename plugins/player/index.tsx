// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {PluginView, type Context, type PluginManifest} from '@openrewind/core';
import type {} from '@openrewind/music';

export const manifest = {
  id: 'org.openrewind.player',
  name: '播放界面',
  version: '1.0.0',
  apiVersion: 3,
} satisfies PluginManifest;
export const name = 'player';
export const inject = ['ui', 'playback'];

function usePlayback(ctx: Context) {
  return useSyncExternalStore(
    useCallback(
      (listener) => {
        const dispose = ctx.playback.subscribe(listener);
        return () => {
          void dispose();
        };
      },
      [ctx],
    ),
    useCallback(() => ctx.playback.snapshot(), [ctx]),
  );
}

function useCommand() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const active = useRef(true);
  const busy = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const run = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(undefined);
    try {
      await action();
    } catch (cause) {
      if (active.current) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      busy.current = false;
      if (active.current) setPending(false);
    }
  };
  return {pending, error, run};
}

function time(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function PlayerBar({ctx}: {ctx: Context}) {
  const state = usePlayback(ctx);
  const command = useCommand();
  if (!state.entry || ctx.ui.currentPage === 'player') return null;
  const playing = state.status === 'playing';
  return (
    <View style={styles.bar}>
      <View style={styles.barRow}>
        <Pressable
          style={styles.barTrack}
          accessibilityRole="button"
          onPress={() => ctx.ui.navigate('player')}
        >
          <Text numberOfLines={1} style={styles.barTitle}>
            {state.entry.track.title}
          </Text>
          <Text numberOfLines={1} style={styles.subtitle}>
            {state.entry.track.artists.join(' / ')}
          </Text>
        </Pressable>
        <Pressable
          style={styles.barButton}
          accessibilityRole="button"
          accessibilityLabel={playing ? '暂停' : '播放'}
          disabled={command.pending || state.status === 'loading'}
          onPress={() =>
            void command.run(() => (playing ? ctx.playback.pause() : ctx.playback.play()))
          }
        >
          {state.status === 'loading' || command.pending ? (
            <ActivityIndicator color="#6652ce" />
          ) : (
            <Text style={styles.actionText}>{playing ? '暂停' : '播放'}</Text>
          )}
        </Pressable>
      </View>
      {(command.error || state.error) && (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {command.error || state.error}
        </Text>
      )}
    </View>
  );
}

function PlayerPage({ctx}: {ctx: Context}) {
  const state = usePlayback(ctx);
  const command = useCommand();
  const [width, setWidth] = useState(0);
  useSyncExternalStore(
    useCallback((listener) => ctx.ui.subscribe(listener), [ctx]),
    useCallback(() => ctx.ui.getRevision(), [ctx]),
  );
  if (!state.entry) return <Text style={styles.empty}>未选择歌曲</Text>;
  const track = state.entry.track;
  const playing = state.status === 'playing';
  const duration = state.durationMs ?? track.durationMs;
  const fraction = duration ? Math.min(1, state.positionMs / duration) : 0;
  const disabled = command.pending || state.status === 'loading';
  const seek = (position: number) => command.run(() => ctx.playback.seek(position));
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {track.artwork && (
        <Image
          source={{uri: track.artwork}}
          style={styles.artwork}
          accessibilityLabel={`${track.title}封面`}
        />
      )}
      <Text style={styles.title}>{track.title}</Text>
      <Text style={styles.subtitle}>{track.artists.join(' / ')}</Text>
      {track.album && <Text style={styles.album}>{track.album}</Text>}
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="播放进度"
        accessibilityValue={{
          min: 0,
          max: duration ?? 0,
          now: state.positionMs,
          text: time(state.positionMs),
        }}
        accessibilityActions={[
          {name: 'increment', label: '快进 15 秒'},
          {name: 'decrement', label: '后退 15 秒'},
        ]}
        accessibilityState={{disabled: disabled || !duration}}
        onAccessibilityAction={(event) => {
          if (!disabled && duration)
            void seek(
              Math.max(
                0,
                Math.min(
                  duration,
                  state.positionMs +
                    (event.nativeEvent.actionName === 'increment' ? 15000 : -15000),
                ),
              ),
            );
        }}
        disabled={disabled || !duration}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={(event) => {
          if (duration && width)
            void seek(
              Math.max(0, Math.min(duration, (event.nativeEvent.locationX / width) * duration)),
            );
        }}
        style={styles.seekTouch}
      >
        <View style={styles.seekTrack}>
          <View style={[styles.seekFill, {width: `${fraction * 100}%`}]} />
        </View>
      </Pressable>
      <View style={styles.timeRow}>
        <Text style={styles.time}>{time(state.positionMs)}</Text>
        <Text style={styles.time}>{duration === undefined ? '—' : time(duration)}</Text>
      </View>
      <View style={styles.controls}>
        <Pressable
          style={styles.control}
          disabled={disabled}
          accessibilityRole="button"
          onPress={() => void command.run(() => ctx.playback.previous())}
        >
          <Text style={styles.actionText}>上一首</Text>
        </Pressable>
        <Pressable
          style={[styles.control, styles.primary]}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={playing ? '暂停' : '播放'}
          onPress={() =>
            void command.run(() => (playing ? ctx.playback.pause() : ctx.playback.play()))
          }
        >
          {disabled ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.primaryText}>{playing ? '暂停' : '播放'}</Text>
          )}
        </Pressable>
        <Pressable
          style={styles.control}
          disabled={disabled}
          accessibilityRole="button"
          onPress={() => void command.run(() => ctx.playback.next())}
        >
          <Text style={styles.actionText}>下一首</Text>
        </Pressable>
      </View>
      {(command.error || state.error) && (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {command.error || state.error}
        </Text>
      )}
      {ctx.ui.entries('detail.actions').map((entry) => (
        <PluginView key={entry.id} entry={entry} />
      ))}
    </ScrollView>
  );
}

export function apply(ctx: Context) {
  ctx.ui.declareSlot('detail.actions');
  ctx.ui.registerPage({id: 'player', title: '播放', component: PlayerPage});
  ctx.ui.registerSlot('shell.bottom', {id: 'player.bar', component: PlayerBar});
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e7e7ec',
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  barRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  barTrack: {flex: 1, minHeight: 48, justifyContent: 'center', gap: 4},
  barTitle: {color: '#202026', fontSize: 15, fontWeight: '600'},
  barButton: {minHeight: 48, minWidth: 56, alignItems: 'center', justifyContent: 'center'},
  page: {padding: 24, gap: 10},
  artwork: {width: '100%', aspectRatio: 1, borderRadius: 12, marginBottom: 20},
  title: {color: '#202026', fontSize: 24, fontWeight: '700'},
  subtitle: {color: '#777782', fontSize: 14},
  album: {color: '#777782', fontSize: 13},
  seekTouch: {height: 48, justifyContent: 'center', marginTop: 18},
  seekTrack: {height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: '#e0dfe8'},
  seekFill: {height: 5, backgroundColor: '#6652ce'},
  timeRow: {flexDirection: 'row', justifyContent: 'space-between', marginTop: -12},
  time: {fontSize: 12, color: '#777782', fontVariant: ['tabular-nums']},
  controls: {flexDirection: 'row', gap: 12, marginVertical: 16},
  control: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#eeedf3',
  },
  primary: {backgroundColor: '#6652ce'},
  primaryText: {color: '#ffffff', fontSize: 16, fontWeight: '600'},
  actionText: {color: '#5542bc', fontSize: 15, fontWeight: '600'},
  error: {color: '#b42336', fontSize: 13, paddingVertical: 8},
  empty: {padding: 24, color: '#777782', fontSize: 15},
});
