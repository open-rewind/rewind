// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {FloatingSheet} from '@openrewind/core/ui';
import type {Context} from '@openrewind/core';
import type {RecordingAlternatives, Track} from '@openrewind/music';
import {useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
import {useOptionalService} from '../../shared/rewind-ui/useOptionalService';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import {Icon} from '../../shared/rewind-ui/components';
import SourceMark from '../../shared/catalog-ui/SourceMark';
import {trackKey} from '../../music-library';

export default function SourceSwitchSheet({
  ctx,
  track,
  close,
  dark,
  showQuality,
  replace,
}: {
  ctx: Context;
  track: Track;
  close(): void;
  dark?: boolean;
  showQuality?: boolean;
  replace?(replacement: Track): Promise<void>;
}) {
  const colors = useDisplayColors(dark);
  const service = useOptionalService(ctx, 'crossSource');
  const playback = useOptionalService(ctx, 'playback');
  const backends = useOptionalService(ctx, 'backends');
  const [result, setResult] = useState<RecordingAlternatives>();
  const [failure, setFailure] = useState<string>();
  const [attempt, retry] = useState(0);
  const [selected, setSelected] = useState<Track>();
  const [busy, setBusy] = useState(false);
  const snapshot = playback?.snapshot();
  const source = ctx.sources.get(track.ref.sourceId);
  useEffect(() => {
    if (!service) return;
    const request = new AbortController();
    setFailure(undefined);
    setResult(undefined);
    void service.alternatives(track, {signal: request.signal}).then(
      (data) => {
        if (!request.signal.aborted) setResult(data);
      },
      (error) => {
        if (!request.signal.aborted) setFailure(errorMessage(error));
      },
    );
    return () => request.abort();
  }, [attempt, service, track]);
  async function play(candidate: Track, save: boolean) {
    if (busy) return;
    setBusy(true);
    setFailure(undefined);
    try {
      if (!playback) throw new Error('播放服务不可用');
      const queue = ctx.queue.snapshot();
      const current = queue.entries.find(({entryId}) => entryId === queue.currentId);
      if (current && trackKey(current.track.ref) === trackKey(track.ref)) {
        if (!(await playback.switchSource(current.entryId, candidate))) {
          if (!playback.failureFor(candidate.ref)) setFailure('播放已切换');
          return;
        }
      } else {
        await playback.playTrack(candidate);
        if (playback.snapshot().error) throw new Error(playback.snapshot().error);
      }
      await ctx.get('sourcePreferences')?.remember(candidate);
      if (save && replace) await replace(candidate);
      close();
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <FloatingSheet open close={close} dark={dark}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <View style={{flexDirection: 'row', alignItems: 'center'}}>
          <Text accessibilityRole="header" style={[styles.title, {color: colors.text, flex: 1}]}>
            {snapshot?.error ? '换源播放' : '播放来源'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="关闭"
            onPress={close}
            style={{height: 48, width: 48, alignItems: 'center', justifyContent: 'center'}}
          >
            <Icon name="close" color={colors.text} size={23} />
          </Pressable>
        </View>
        <Text style={{color: colors.secondaryText}} numberOfLines={2}>
          {[
            track.title,
            track.artists.join(' / '),
            showQuality && snapshot?.backendId
              ? backends?.get(snapshot.backendId)?.name
              : undefined,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        <View style={styles.row}>
          <SourceMark id={track.ref.sourceId} name={source?.name ?? track.ref.sourceId} size={26} />
          <View style={styles.copy}>
            <Text style={[styles.label, {color: colors.text}]}>
              {source?.name ?? track.ref.sourceId}
            </Text>
            <Text style={{color: colors.secondaryText}}>
              {playback?.failureFor(track.ref) ??
                (!source
                  ? '音源已停用'
                  : snapshot?.entry && trackKey(snapshot.entry.track.ref) === trackKey(track.ref)
                    ? snapshot.offline
                      ? '当前使用 · 已下载'
                      : '当前使用'
                    : '原来源')}
            </Text>
          </View>
        </View>
        {showQuality &&
          playback &&
          snapshot &&
          !snapshot.error &&
          source?.supportsQuality &&
          !snapshot.offline && (
            <View style={styles.actions}>
              <Text style={[styles.heading, {color: colors.text, width: '100%'}]}>
                本次播放音质
              </Text>
              {(['standard', 'high'] as const).map((quality) => (
                <Pressable
                  key={quality}
                  accessibilityRole="radio"
                  accessibilityState={{checked: snapshot.quality === quality}}
                  onPress={() => {
                    close();
                    void playback.setQuality(quality).catch(ctx.rewindUi.reportError);
                  }}
                  style={[
                    styles.button,
                    {
                      backgroundColor:
                        snapshot.quality === quality ? colors.accent : colors.elevated,
                    },
                  ]}
                >
                  <Text
                    style={{color: snapshot.quality === quality ? colors.onAccent : colors.text}}
                  >
                    {quality === 'high' ? '高音质' : '标准音质'}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        {showQuality && (
          <Text accessibilityRole="header" style={[styles.heading, {color: colors.text}]}>
            其他音源
          </Text>
        )}
        {!service ? (
          <Text style={{color: colors.secondaryText}}>换源服务不可用</Text>
        ) : !result && !failure ? (
          <ActivityIndicator color={colors.accent} style={{padding: 12}} />
        ) : result?.candidates.length ? (
          result.candidates.map((candidate) => {
            const provider = ctx.sources.get(candidate.ref.sourceId);
            const diff =
              track.durationMs && candidate.durationMs
                ? Math.round((candidate.durationMs - track.durationMs) / 1000)
                : undefined;
            const offset = diff ? `时长${diff > 0 ? '+' : ''}${diff} 秒` : undefined;
            const reason = playback?.failureFor(candidate.ref);
            const offline = ctx.get('offlineMusic')?.uri(candidate.ref);
            return (
              <View key={JSON.stringify(candidate.ref)}>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => (replace ? setSelected(candidate) : void play(candidate, false))}
                  style={({pressed}) => [
                    styles.row,
                    {backgroundColor: pressed ? colors.elevated : colors.bar},
                  ]}
                >
                  <SourceMark
                    id={candidate.ref.sourceId}
                    name={provider?.name ?? candidate.ref.sourceId}
                    size={26}
                  />
                  <View style={styles.copy}>
                    <Text style={[styles.label, {color: colors.text}]} numberOfLines={1}>
                      {provider?.name ?? candidate.ref.sourceId}
                    </Text>
                    <Text style={[styles.meta, {color: colors.secondaryText}]} numberOfLines={2}>
                      {[
                        candidate.title !== track.title && candidate.title,
                        candidate.album,
                        offset,
                        reason ??
                          (offline
                            ? '已下载'
                            : provider?.id === 'org.openrewind.local'
                              ? '设备文件'
                              : provider?.supportsQuality
                                ? '支持高音质 · 待验证'
                                : '待验证'),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  {reason ? (
                    <Text style={{color: colors.accent}}>重试</Text>
                  ) : (
                    <Icon name="chevron-right" color={colors.secondaryText} size={22} />
                  )}
                </Pressable>
                {selected === candidate && (
                  <View style={styles.actions}>
                    <Pressable
                      disabled={busy}
                      onPress={() => void play(candidate, false)}
                      style={styles.button}
                    >
                      <Text style={{color: colors.accent}}>仅本次播放</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy}
                      onPress={() => void play(candidate, true)}
                      style={styles.button}
                    >
                      <Text style={{color: colors.accent}}>替换歌单条目</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })
        ) : result ? (
          <Text style={{color: colors.secondaryText}}>其他音源暂未找到同一录音</Text>
        ) : null}
        {result?.failures.map(({sourceId, message}) => (
          <Text key={sourceId} style={{color: colors.secondaryText}}>
            {ctx.sources.get(sourceId)?.name ?? sourceId} · {message}
          </Text>
        ))}
        {!!failure && (
          <Text accessibilityRole="alert" style={{color: colors.danger}}>
            {failure}
          </Text>
        )}
        {busy && <ActivityIndicator color={colors.accent} accessibilityLabel="正在准备播放" />}
        {snapshot?.error &&
          playback &&
          snapshot.entry &&
          trackKey(snapshot.entry.track.ref) === trackKey(track.ref) && (
            <Pressable
              style={styles.button}
              disabled={busy}
              onPress={() => {
                close();
                void playback.next().catch(ctx.rewindUi.reportError);
              }}
            >
              <Text style={{color: colors.accent}}>跳过这首</Text>
            </Pressable>
          )}
        {((failure && !result) || !!result?.failures.length) && (
          <Pressable onPress={() => retry((value) => value + 1)} style={styles.button}>
            <Text style={{color: colors.accent}}>重试查找</Text>
          </Pressable>
        )}
      </ScrollView>
    </FloatingSheet>
  );
}

const styles = StyleSheet.create({
  body: {paddingHorizontal: 20, paddingBottom: 16, gap: 10},
  title: {fontSize: 22, fontWeight: '700'},
  heading: {fontSize: 16, fontWeight: '700', marginTop: 6},
  row: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    minHeight: 58,
    borderRadius: 12,
    padding: 8,
  },
  copy: {flex: 1, gap: 2},
  label: {fontSize: 15, fontWeight: '600'},
  meta: {fontSize: 12, fontVariant: ['tabular-nums']},
  actions: {flexDirection: 'row', gap: 8, flexWrap: 'wrap'},
  button: {minHeight: 48, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center'},
});
