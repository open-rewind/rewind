// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React from 'react';
import {ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import type {MusicSource, SourcePlaylist, Track} from '@openrewind/music';
import {playlistDestination, type PlaylistDestination} from '../../playlists/destinations';
import CreatePlaylist from '../../playlists/rewind/CreatePlaylist';
import {toTrack} from '../../shared/catalog-ui/services/cordisTracks';
import {emitter} from '../../shared/rewind-ui/events';
import {subscribeModal} from '../../shared/rewind-ui/modals/commands';
import type {ModalEvents} from '../../shared/rewind-ui/modals/types';
import {toast} from '../../shared/rewind-ui/native/toast';
import {getContext} from '../../shared/rewind-ui/runtime';
import {palette} from '../../shared/rewind-ui/theme/constants';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import {errorMessage} from '../../shared/rewind-ui/utils/types';

interface Selection {
  target: PlaylistDestination;
  source: MusicSource;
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

export default class CollectModal extends React.PureComponent<Record<string, never>, State> {
  static contextType = ReducedMotionContext;
  context = false;
  state: State = closed;
  private current?: Selection;
  private writing = false;
  private subscription?: {remove(): void};
  private stopSources?: () => unknown;

  componentDidMount() {
    this.subscription = subscribeModal('CollectModal', this.open);
    const sources = getContext().sources;
    this.stopSources = sources.subscribe(() => {
      if (this.current && sources.get(this.current.source.id) !== this.current.source) this.close();
    });
  }
  componentWillUnmount() {
    this.current?.request.abort();
    this.current = undefined;
    this.subscription?.remove();
    this.stopSources?.();
  }
  close = () => {
    this.current?.request.abort();
    this.current = undefined;
    this.writing = false;
    this.setState(closed);
  };
  open = (event: ModalEvents['CollectModal']) => {
    this.close();
    try {
      const tracks = (event.song ? [event.song] : event.data).map((song) =>
        toTrack(song, event.api),
      );
      if (!tracks.length) return;
      const id = tracks[0].ref.sourceId;
      if (tracks.some((track) => track.ref.sourceId !== id))
        throw new Error('请选取同一音源的歌曲');
      const ctx = getContext();
      const source = ctx.sources.get(id);
      const target = source && playlistDestination(ctx, source);
      if (!source || !target?.add) throw new Error('该音源不支持加入歌单');
      this.current = {source, target, tracks, request: new AbortController()};
      this.setState({selection: this.current, loading: true});
      void this.load(this.current);
    } catch (cause) {
      toast(errorMessage(cause));
    }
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
  add = async (playlist: SourcePlaylist) => {
    const selection = this.current;
    if (!selection || !playlist.writable || this.writing) return;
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
    await this.add(item);
  };
  render() {
    const {selection, items, loading, saving, create, error} = this.state;
    if (!selection) return null;
    const {target} = selection;
    const ctx = getContext();
    const account = ctx.get('catalogAccounts')?.get(target.id);
    const needsLogin = account && !account.snapshot().loginProfile;
    if (create)
      return (
        <CreatePlaylist
          destinations={[target]}
          closeModal={() => this.setState({create: false})}
          createPL={this.create}
        />
      );
    return (
      <Modal
        visible
        animationType={this.context ? 'none' : 'slide'}
        onRequestClose={() => {
          if (!this.writing) this.close();
        }}
      >
        <SafeAreaView style={styles.page}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              加入歌单
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={this.close}
              style={styles.button}
            >
              <Text style={styles.action}>取消</Text>
            </Pressable>
          </View>
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.content}
            ListHeaderComponent={
              <View>
                <Text style={styles.source}>{target.name}</Text>
                {needsLogin ? (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.button}
                    onPress={() => {
                      this.close();
                      ctx.rewindUi.navigate('MusicAccounts');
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
                <Text style={styles.source}>暂无可添加歌曲的歌单</Text>
              ) : undefined
            }
            renderItem={({item}) => (
              <Pressable
                accessibilityRole="button"
                disabled={saving || loading}
                style={styles.row}
                onPress={() => void this.add(item)}
              >
                <Text style={styles.label}>{item.title}</Text>
                {item.trackCount !== undefined && (
                  <Text style={styles.source}>{item.trackCount} 首</Text>
                )}
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    );
  }
}
const styles = StyleSheet.create({
  page: {flex: 1, backgroundColor: palette.background},
  content: {paddingHorizontal: 20, paddingBottom: 24},
  header: {
    paddingHorizontal: 20,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {fontSize: 22, fontWeight: '700', color: palette.text},
  button: {minHeight: 48, minWidth: 48, justifyContent: 'center'},
  action: {fontSize: 16, color: palette.accent},
  row: {
    minHeight: 54,
    paddingVertical: 8,
    justifyContent: 'center',
    borderBottomColor: palette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: {fontSize: 17, color: palette.text},
  source: {fontSize: 14, color: palette.secondaryText, paddingVertical: 4},
  error: {color: palette.danger},
});
