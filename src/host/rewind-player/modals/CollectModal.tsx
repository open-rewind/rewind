// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React from 'react';
import {ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import type {SourcePlaylist, Track} from '@openrewind/music';
import {
  collectDestinations,
  type PlaylistDestination,
  watchPlaylistOwner,
} from '../../playlists/destinations';
import {FloatingSheet} from '@openrewind/core/ui';
import CreatePlaylist from '../../playlists/rewind/CreatePlaylist';
import {toTrack} from '../../shared/catalog-ui/services/cordisTracks';
import {emitter} from '../../shared/rewind-ui/events';
import {subscribeModal} from '../../shared/rewind-ui/modals/commands';
import type {ModalEvents} from '../../shared/rewind-ui/modals/types';
import {toast} from '../../shared/rewind-ui/native/toast';
import {getContext} from '../../shared/rewind-ui/runtime';
import {themedStyles, useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
import type {DisplayColors} from '../../shared/rewind-ui/theme/artworkColors';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import {errorMessage} from '../../shared/rewind-ui/utils/types';
import SourceFilters from '../../rewind-library/SourceFilters';
import EmptyState from '../../shared/rewind-ui/components/EmptyState';
import {Icon} from '../../shared/rewind-ui/components';
import icons from '../../shared/rewind-ui/theme/icons';

interface Selection {
  target: PlaylistDestination;
  tracks: readonly Track[];
  request: AbortController;
}
interface State {
  selection?: Selection;
  items: readonly SourcePlaylist[];
  loading: boolean;
  saving: boolean;
  create: boolean;
  error: string;
}
const closed: State = {
  selection: undefined,
  items: [],
  loading: false,
  saving: false,
  create: false,
  error: '',
};

export class CollectModal extends React.PureComponent<{colors: DisplayColors}, State> {
  static contextType = ReducedMotionContext;
  context = false;
  state: State = closed;
  private current?: Selection;
  private writing = false;
  private subscription?: {remove(): void};
  private stopOwner?: () => void;

  componentDidMount() {
    this.subscription = subscribeModal('CollectModal', this.open);
  }
  componentWillUnmount() {
    this.current?.request.abort();
    this.current = undefined;
    this.subscription?.remove();
    this.stopOwner?.();
  }
  close = () => {
    this.stopOwner?.();
    this.stopOwner = undefined;
    this.current?.request.abort();
    this.current = undefined;
    this.writing = false;
    this.setState(closed);
  };
  open = (event: ModalEvents['CollectModal']) => {
    this.close();
    try {
      const tracks =
        'tracks' in event
          ? event.tracks
          : (event.song ? [event.song] : event.data).map((song) => toTrack(song, event.api));
      if (!tracks.length) return;
      const targets = this.destinations(tracks);
      const target = targets.find(({id}) => !this.needsLogin(id)) ?? targets[0];
      if (!target) throw new Error('没有可加入这些歌曲的歌单来源');
      this.select(target, tracks);
    } catch (cause) {
      toast(errorMessage(cause));
    }
  };
  destinations = (tracks: readonly Track[]) => {
    const id = tracks[0].ref.sourceId;
    return collectDestinations(
      getContext(),
      tracks.every(({ref}) => ref.sourceId === id) ? id : undefined,
    );
  };
  needsLogin = (id: string) => {
    const account = getContext().get('catalogAccounts')?.get(id);
    return !!account && account.snapshot().loginProfile?.userId == null;
  };
  select = (target: PlaylistDestination, tracks: readonly Track[]) => {
    if (this.writing || this.current?.target.id === target.id) return;
    const ctx = getContext();
    this.stopOwner?.();
    this.current?.request.abort();
    const selection = {target, tracks, request: new AbortController()};
    this.current = selection;
    this.stopOwner = watchPlaylistOwner(ctx, target.id, this.close);
    this.setState({...closed, selection});
    if (!this.needsLogin(target.id)) void this.load(selection);
  };
  load = async (selection: Selection) => {
    this.setState({loading: true, error: ''});
    try {
      const items = await selection.target.list(selection.request.signal);
      if (this.current === selection)
        this.setState({items: items.filter((item) => item.writable), loading: false});
    } catch (cause) {
      if (this.current === selection) this.setState({error: errorMessage(cause), loading: false});
    }
  };
  add = async (playlist: SourcePlaylist, selection = this.current) => {
    if (!selection || this.current !== selection || !playlist.writable || this.writing) return;
    this.writing = true;
    this.setState({saving: true, error: ''});
    try {
      await selection.target.add!(playlist.id, selection.tracks, selection.request.signal);
      if (this.current !== selection) return;
      this.close();
    } catch (cause) {
      if (this.current === selection) this.setState({error: errorMessage(cause), saving: false});
    } finally {
      if (this.current === selection) this.writing = false;
      emitter.emit('SourcePlaylistChanged', {
        sourceId: selection.target.id,
        playlistId: playlist.id,
      });
    }
  };
  create = async (id: string, title: string, artwork?: string) => {
    const selection = this.current;
    if (selection?.target.id !== id || !selection.target.create)
      throw new Error('当前音源不能创建歌单');
    const item = await selection.target.create(title, selection.request.signal, artwork);
    if (this.current !== selection) return;
    this.setState(({items}) => ({
      create: false,
      items: [item, ...items.filter((entry) => entry.id !== item.id)],
    }));
    if (!item.writable) {
      emitter.emit('SourcePlaylistChanged', {sourceId: id, playlistId: item.id});
      this.setState({error: '已创建歌单，音源未提供写入权限'});
      return;
    }
    await this.add(item, selection);
  };
  render() {
    const {colors} = this.props;
    const styles = resolveStyles(colors);
    const {selection, items, loading, saving, create, error} = this.state;
    if (!selection) return null;
    const {target} = selection;
    const ctx = getContext();
    const account = ctx.get('catalogAccounts')?.get(target.id);
    const needsLogin = this.needsLogin(target.id);
    const targets = this.destinations(selection.tracks);
    if (create)
      return (
        <CreatePlaylist
          destinations={[target]}
          closeModal={() => this.setState({create: false})}
          createPL={this.create}
        />
      );
    return (
      <FloatingSheet
        open
        close={() => {
          if (!this.writing) this.close();
        }}
      >
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            加入歌单
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="关闭加入歌单"
            disabled={saving}
            onPress={this.close}
            style={styles.button}
          >
            <Icon name={icons.WINDOW_CLOSE} size={22} />
          </Pressable>
        </View>
        <FlatList
          key={target.id}
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.content}
          ListHeaderComponent={
            <View>
              {targets.length > 1 ? (
                <SourceFilters
                  sources={targets}
                  selected={target.id}
                  includeAll={false}
                  onChange={(id) => {
                    const next = targets.find((candidate) => candidate.id === id);
                    if (next) this.select(next, selection.tracks);
                  }}
                />
              ) : (
                <Text style={styles.source}>{target.name}</Text>
              )}
              {account && needsLogin ? (
                <Pressable
                  accessibilityRole="button"
                  style={styles.button}
                  onPress={() => {
                    this.close();
                    ctx.ui.navigate(account.page);
                  }}
                >
                  <Text style={styles.action}>登录{target.name}</Text>
                </Pressable>
              ) : (
                target.create && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={saving || loading}
                    style={styles.button}
                    onPress={() => this.setState({create: true, error: ''})}
                  >
                    <Text style={styles.action}>新建歌单</Text>
                  </Pressable>
                )
              )}
              {(loading || saving) && <ActivityIndicator />}
              {!!error && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              )}
              {!loading && !!error && !items.length && (
                <Pressable
                  accessibilityRole="button"
                  style={styles.button}
                  onPress={() => void this.load(selection)}
                >
                  <Text style={styles.action}>重新加载</Text>
                </Pressable>
              )}
            </View>
          }
          ListEmptyComponent={
            !loading && !error && !needsLogin ? (
              <EmptyState icon="playlist-music" title="暂无可添加歌曲的歌单" />
            ) : undefined
          }
          renderItem={({item}) => (
            <Pressable
              accessibilityRole="button"
              disabled={saving || loading}
              style={styles.row}
              onPress={() => void this.add(item, selection)}
            >
              <Text style={styles.label}>{item.title}</Text>
              {item.trackCount !== undefined && (
                <Text style={styles.source}>{item.trackCount} 首</Text>
              )}
            </Pressable>
          )}
        />
      </FloatingSheet>
    );
  }
}
export default function ThemedCollectModal() {
  return <CollectModal colors={useDisplayColors()} />;
}

const resolveStyles = themedStyles((colors) =>
  StyleSheet.create({
    content: {paddingHorizontal: 20, paddingBottom: 24},
    header: {
      paddingHorizontal: 20,
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    title: {fontSize: 22, fontWeight: '700', color: colors.text},
    button: {minHeight: 48, minWidth: 48, justifyContent: 'center'},
    action: {fontSize: 16, color: colors.accent},
    row: {
      minHeight: 54,
      paddingVertical: 8,
      justifyContent: 'center',
      borderBottomColor: colors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    label: {fontSize: 17, color: colors.text},
    source: {fontSize: 14, color: colors.secondaryText, paddingVertical: 4},
    error: {color: colors.danger},
  }),
);
