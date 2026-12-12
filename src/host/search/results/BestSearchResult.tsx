// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {CatalogEntity, MusicSource} from '@openrewind/music';
import {getContext} from '../../shared/rewind-ui/runtime';
import {useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
import Artwork from '../../shared/rewind-ui/components/Artwork';
import Icon from '../../shared/rewind-ui/components/Icon';
import ArtworkShelf, {ShelfTile} from '../../rewind-library/ArtworkShelf';

type EntityMatch = {kind: 'singers' | 'albums'; item: CatalogEntity; source: MusicSource};
const normalize = (text: string) => text.normalize('NFKC').trim().toLocaleLowerCase();

export default function BestSearchResult({
  query,
  sources,
}: {
  query: string;
  sources: readonly MusicSource[];
}) {
  const colors = useDisplayColors();
  const ctx = getContext();
  const [state, setState] = useState<readonly EntityMatch[]>([]);
  const [selection, setSelection] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    setState([]);
    setSelection(undefined);
    const requests = sources.flatMap((source) =>
      (['singers', 'albums'] as const).flatMap((kind) => {
        if (!source.entities?.kinds.includes(kind)) return [];
        return [
          source.entities
            .search(kind, query, {offset: 0, signal: controller.signal})
            .then(({items}) => items.slice(0, 6).map((item) => ({kind, item, source}))),
        ];
      }),
    );
    void Promise.allSettled(requests).then((responses) => {
      if (!controller.signal.aborted)
        setState(
          responses.flatMap((response) => (response.status === 'fulfilled' ? response.value : [])),
        );
    });
    return () => controller.abort();
  }, [query, sources]);
  const exact = state.filter(({item}) => normalize(item.title) === normalize(query));
  const winner = exact.find(({kind}) => kind === 'singers') ?? exact[0] ?? state[0];
  const options = winner
    ? state.filter(
        ({kind, item}) =>
          kind === winner.kind && normalize(item.title) === normalize(winner.item.title),
      )
    : [];
  const variants = [...new Map(options.map((option) => [option.source.id, option])).values()];
  const selected = variants.find(({source}) => source.id === selection) ?? winner;
  const albums = state.filter(({kind}) => kind === 'albums').slice(0, 8);
  const play = async (target: EntityMatch) => {
    const {kind, item, source} = target;
    const signal = new AbortController().signal;
    const reader = kind === 'singers' ? source.artistDetails : source.albumDetails;
    const tracks = reader
      ? (await reader.read(item.id, signal)).tracks
      : await source.entityTracks?.(kind === 'singers' ? 'artist' : 'album', item.id, {signal});
    if (!tracks?.length) throw new Error('没有可播放的曲目');
    ctx.queue.replace(tracks, 0, {shuffle: false, contextTitle: item.title});
    await ctx.playback.play();
  };
  if (!selected) return null;
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.heading, {color: colors.text}]}>
        相关结果
      </Text>
      <View style={[styles.card, {backgroundColor: colors.bar}]}>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            onPress={() => ctx.ui.navigate(selected.item.page.id, selected.item.page.params)}
            style={styles.link}
          >
            <Artwork
              uri={selected.item.artwork}
              style={[styles.artwork, selected.kind === 'singers' && {borderRadius: 999}]}
            />
            <View style={styles.copy}>
              <Text style={[styles.title, {color: colors.text}]} numberOfLines={2}>
                {selected.item.title}
              </Text>
              <Text style={{color: colors.secondaryText}} numberOfLines={1}>
                {[selected.kind === 'singers' ? '艺人' : '专辑', selected.source.name].join(' · ')}
              </Text>
            </View>
          </Pressable>
          {((selected.kind === 'singers'
            ? selected.source.artistDetails
            : selected.source.albumDetails) ||
            selected.source.entityTracks) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="播放最佳结果"
              style={[styles.play, {backgroundColor: colors.accent}]}
              onPress={() => void play(selected).catch(ctx.rewindUi.reportError)}
            >
              <Icon name="play" color={colors.onAccent} />
            </Pressable>
          )}
        </View>
        {variants.length > 1 && (
          <View style={styles.variants}>
            {variants.map(({source}) => (
              <Pressable
                key={source.id}
                accessibilityRole="radio"
                accessibilityState={{checked: selected.source.id === source.id}}
                onPress={() => setSelection(source.id)}
                style={[styles.variant, {backgroundColor: colors.elevated}]}
              >
                <Text
                  style={{color: selected.source.id === source.id ? colors.accent : colors.text}}
                >
                  {source.name}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {!!albums.length && (
        <>
          <Text accessibilityRole="header" style={[styles.heading, {color: colors.text}]}>
            专辑
          </Text>
          <ArtworkShelf>
            {albums.map(({item, source}) => (
              <ShelfTile
                key={source.id + '/' + item.id}
                title={item.title}
                subtitle={item.subtitle}
                artwork={item.artwork}
                onPress={() => ctx.ui.navigate(item.page.id, item.page.params)}
              />
            ))}
          </ArtworkShelf>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {gap: 8, paddingBottom: 12, marginHorizontal: -20},
  heading: {marginHorizontal: 20, fontWeight: '700', fontSize: 20},
  card: {borderRadius: 16, marginHorizontal: 20, padding: 12, gap: 8},
  row: {flexDirection: 'row', alignItems: 'center', gap: 9},
  link: {flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12},
  copy: {flex: 1, gap: 4},
  title: {fontSize: 20, fontWeight: '700'},
  artwork: {width: 72, height: 72, borderRadius: 12},
  play: {width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center'},
  variants: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  variant: {minHeight: 44, paddingHorizontal: 13, borderRadius: 999, justifyContent: 'center'},
});
