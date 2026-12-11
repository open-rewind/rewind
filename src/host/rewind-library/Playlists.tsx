// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {themedStyles} from '../shared/rewind-ui/theme/useDisplayColors';
import {DisplayThemeContext} from '@openrewind/core';
import React from 'react';
import {Alert, FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import type {Dispose, MusicAccount, MusicSource, SourcePlaylist} from '@openrewind/music';
import Icon from '../shared/rewind-ui/components/Icon';
import EmptyState from '../shared/rewind-ui/components/EmptyState';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import locales from '../shared/rewind-ui/locales/index';
import playlistFiles from '../shared/rewind-ui/storage/playlistFiles';
import CreatePlaylist from '../playlists/rewind/CreatePlaylist';
import {toast} from '../shared/rewind-ui/native/toast';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import type {Navigation} from '../shared/rewind-ui/navigation/types';
import type {CustomPlaylist} from '../shared/rewind-ui/storage/models';
import {isCatalogAccount, type CatalogAccount} from '../shared/catalog-ui/accounts';
import {getContext} from '../shared/rewind-ui/runtime';
import {devicePlaylistDestination, sourcePlaylistDestination} from '../playlists/destinations';
import {sourceIds} from '../shared/catalog-ui/services/sourceIds';
import {emitter} from '../shared/rewind-ui/events';
import SourceFilterBar from './SourceFilterBar';
import LibraryGridTile from './LibraryGridTile';
import {allFavoritesSourceId} from './AllFavorites';

interface Props {
  create?: boolean;
  onCreateClose?(): void;
  sourceId?: string;
  sourceFilter?: string;
  header?: React.ReactNode;
  query?: string;
  grid?: boolean;
  sort?: 'added' | 'title' | 'recent';
  apisOrder: readonly string[];
  accounts: readonly MusicAccount[];
  errors: ReadonlyMap<string, string>;
  onError(sourceId: string, message?: string): void;
  navigation: Navigation;
  onRefresh(account: CatalogAccount): Promise<void>;
}

interface LibraryRow {
  id: string;
  title: string;
  subtitle: string;
  image?: string;
  open(): void;
  remove?(): void;
}

export default class Playlists extends React.PureComponent<
  Props,
  {
    custom: CustomPlaylist[];
    showModal: boolean;
    selected: string;
    createFor?: string;
    refreshing: boolean;
    remote: ReadonlyMap<MusicSource, readonly SourcePlaylist[]>;
  }
> {
  static contextType = DisplayThemeContext;

  state = {
    custom: [] as CustomPlaylist[],
    showModal: this.props.create === true,
    selected: this.props.sourceId ?? '',
    createFor: undefined as string | undefined,
    refreshing: false,
    remote: new Map<MusicSource, readonly SourcePlaylist[]>(),
  };
  private active = false;
  private unsubscribe?: Dispose;
  private unsubscribeSources?: Dispose;
  private unsubscribeCollections?: () => boolean;
  private sourceRequests = new Map<string, AbortController>();
  private lifetime = new AbortController();
  private changes?: {remove(): void};
  private stopAccounts: (() => void)[] = [];

  watchAccounts() {
    for (const stop of this.stopAccounts) stop();
    this.stopAccounts = this.props.accounts.map((account) => {
      let userId = account.snapshot().loginProfile?.userId;
      return account.subscribe(() => {
        const next = account.snapshot().loginProfile?.userId;
        if (next === userId) return;
        userId = next;
        if (!isCatalogAccount(account) || !account.home) void this.loadSourcePlaylists(true);
        else this.forceUpdate();
      });
    });
  }

  componentDidMount() {
    this.active = true;
    const ctx = getContext();
    this.unsubscribe = ctx.get('playlists')?.subscribe(this.loadLocalPlaylist);
    this.unsubscribeCollections = ctx
      .get('libraryCollections')
      ?.subscribe(() => this.forceUpdate());
    this.unsubscribeSources = ctx.sources.subscribe(() => void this.loadSourcePlaylists());
    this.watchAccounts();
    this.changes = emitter.addListener('SourcePlaylistChanged', ({sourceId}) => {
      if (sourceId === sourceIds.local) return;
      const account = this.props.accounts.find((item) => item.id === sourceId);
      if (account && isCatalogAccount(account) && account.home) void this.props.onRefresh(account);
      else void this.loadSourcePlaylists(false, sourceId);
    });
    void this.loadLocalPlaylist();
    void this.loadSourcePlaylists();
  }

  componentWillUnmount() {
    for (const stop of this.stopAccounts) stop();
    this.active = false;
    this.sourceRequests.forEach((request) => request.abort());
    this.sourceRequests.clear();
    this.lifetime.abort();
    this.changes?.remove();
    void this.unsubscribe?.();
    void this.unsubscribeSources?.();
    void this.unsubscribeCollections?.();
  }

  loadLocalPlaylist = async () => {
    try {
      const {playlists} = await playlistFiles.getPlaylist();
      if (this.active) {
        this.props.onError(sourceIds.local);
        this.setState({custom: playlists});
      }
    } catch (error) {
      if (this.active) this.props.onError(sourceIds.local, errorMessage(error));
    }
  };

  componentDidUpdate(previous: Readonly<Props>) {
    if (previous.accounts !== this.props.accounts) {
      this.watchAccounts();
      void this.loadSourcePlaylists(true);
    }
    if (this.props.create && !previous.create && !this.state.showModal) {
      this.setState({showModal: true, createFor: this.props.sourceFilter || undefined});
    }
  }

  loadSourcePlaylists = async (reset = false, sourceId?: string) => {
    if (sourceId === undefined) {
      this.sourceRequests.forEach((request) => request.abort());
      this.sourceRequests.clear();
    }
    const sources = getContext()
      .sources.list()
      .filter(({id, playlists}) => {
        if (!playlists) return false;
        const account = this.props.accounts.find((item) => item.id === id);
        return (
          !account ||
          ((!isCatalogAccount(account) || !account.home) && !!account.snapshot().loginProfile)
        );
      });
    if (sourceId === undefined) {
      this.setState(({remote}) => ({
        remote: reset
          ? new Map()
          : new Map([...remote].filter(([source]) => sources.includes(source))),
      }));
    }
    await Promise.all(
      sources
        .filter(({id}) => sourceId === undefined || id === sourceId)
        .map(async (source) => {
          this.sourceRequests.get(source.id)?.abort();
          const request = new AbortController();
          this.sourceRequests.set(source.id, request);
          const {signal} = request;
          this.props.onError(source.id);
          try {
            const playlists = await source.playlists!.list({signal});
            signal.throwIfAborted();
            this.setState(({remote}) => ({remote: new Map(remote).set(source, playlists)}));
          } catch (error) {
            if (!signal.aborted) this.props.onError(source.id, errorMessage(error));
          } finally {
            if (this.sourceRequests.get(source.id) === request) {
              this.sourceRequests.delete(source.id);
            }
          }
        }),
    );
  };

  retrySource = async (sourceId: string) => {
    if (sourceId === sourceIds.local) return this.loadLocalPlaylist();
    const account = this.props.accounts.find((item) => item.id === sourceId);
    if (account && isCatalogAccount(account) && account.home) return this.props.onRefresh(account);
    await this.loadSourcePlaylists(false, sourceId);
  };

  createPL = async (
    sourceId: string,
    title: string,
    artwork?: string,
    signal = this.lifetime.signal,
  ) => {
    const target = this.destinations().find((item) => item.id === sourceId);
    if (!target?.create) throw new Error('当前音源不能创建歌单');
    signal.throwIfAborted();
    const created = await target.create(title, signal, artwork);
    if (signal.aborted || this.lifetime.signal.aborted) return;
    this.setState({showModal: false, selected: sourceId});
    this.props.onCreateClose?.();
    if (sourceId !== sourceIds.local)
      emitter.emit('SourcePlaylistChanged', {sourceId, playlistId: created.id});
  };

  destinations() {
    const ctx = getContext();
    const builtins = this.props.accounts.filter(isCatalogAccount);
    const order = this.props.apisOrder.map((key) =>
      key === 'custom' ? sourceIds.local : builtins.find((account) => account.key === key)?.id,
    );
    const rank = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
    return [devicePlaylistDestination(ctx), ...ctx.sources.list().map(sourcePlaylistDestination)]
      .filter((item) => item !== undefined)
      .sort((a, b) => rank(a.id) - rank(b.id));
  }

  deleteLocalPL = async (id: string) => {
    try {
      await playlistFiles.remove(id);
    } catch (error) {
      toast('删除歌单失败：' + errorMessage(error));
    }
  };

  refresh = async () => {
    if (this.state.refreshing) return;
    this.setState({refreshing: true});
    try {
      await Promise.all([
        this.loadLocalPlaylist(),
        this.loadSourcePlaylists(),
        ...this.props.accounts.filter(isCatalogAccount).map(this.props.onRefresh),
      ]);
    } finally {
      if (this.active) this.setState({refreshing: false});
    }
  };

  rows(sourceId?: string): LibraryRow[] {
    if (sourceId === sourceIds.local) {
      const ctx = getContext();
      const saved = (ctx.get('libraryCollections')?.snapshot() ?? []).filter(
        ({kind}) => kind === 'playlist',
      );
      const own = this.state.custom.map((playlist) => ({
        id: 'rewind/' + playlist.id,
        title: playlist.title,
        image: playlist.img,
        subtitle: playlist.tracks.length + ' 首',
        open: () =>
          this.props.navigation.navigate('PlaylistPage', {
            sourceId: sourceIds.local,
            id: playlist.id,
            title: playlist.title,
            artwork: playlist.img,
          }),
        remove: () =>
          Alert.alert(locales.CONFIRM_DELETE_CUSTOM_MIX, locales.CAN_NOT_RECOVER, [
            {text: locales.CANCEL, style: 'cancel'},
            {
              text: locales.CONFIRM,
              style: 'destructive',
              onPress: () => void this.deleteLocalPL(playlist.id),
            },
          ]),
      }));
      return [
        ...own,
        ...saved.map((playlist) => ({
          id: JSON.stringify(['saved', playlist.sourceId, playlist.id]),
          title: playlist.title,
          image: playlist.artwork,
          subtitle: ctx.sources.get(playlist.sourceId)?.name ?? '音源已停用',
          open: () => this.props.navigation.navigate('PlaylistPage', playlist),
          remove: () =>
            void ctx.libraryCollections.set(playlist, false).catch(ctx.rewindUi.reportError),
        })),
      ];
    }
    const account = this.props.accounts.find((item) => item.id === sourceId);
    if (account && !account.snapshot().loginProfile) return [];
    if (account && isCatalogAccount(account) && account.home) {
      const {home} = account;
      const {playlists = [], loginProfile: profile} = account.snapshot();
      return playlists.map((playlist, index) => {
        const item = home.displayPlaylist(playlist, profile);
        return {
          id: account.id + '/' + (playlist.id ?? playlist.dissid ?? index),
          title: item.title || '未命名歌单',
          image: item.img,
          subtitle: [
            item.ownership === 'owned'
              ? '我创建的'
              : item.ownership === 'saved'
                ? '我收藏的'
                : undefined,
            item.subtitle,
          ]
            .filter(Boolean)
            .join(' · '),
          open: () => home.openPlaylist(playlist, index, profile),
        };
      });
    }
    const source = sourceId && getContext().sources.get(sourceId);
    return source
      ? (this.state.remote.get(source) ?? []).map((playlist) => ({
          id: JSON.stringify([source.id, playlist.id]),
          title: playlist.title,
          image: playlist.artwork,
          subtitle: playlist.trackCount === undefined ? '' : playlist.trackCount + ' 首',
          open: () =>
            this.props.navigation.navigate('PlaylistPage', {
              sourceId: source.id,
              id: playlist.id,
              title: playlist.title,
              artwork: playlist.artwork,
              writable: playlist.writable,
            }),
        }))
      : [];
  }

  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const styles = resolveStyles(themeColors);

    const destinations = this.destinations();
    const {sourceFilter, grid, sort, query} = this.props;
    const selection = sourceFilter ?? this.state.selected;
    const selected = destinations.find((item) => item.id === selection);
    const visible = selection ? destinations.filter(({id}) => id === selection) : destinations;
    const term = query?.trim().toLocaleLowerCase();
    const rows = visible
      .flatMap((source) =>
        this.rows(source.id).map((row) => ({
          ...row,
          source,
        })),
      )
      .filter(
        (item) =>
          !term ||
          [item.title, item.subtitle].some((text) => text.toLocaleLowerCase().includes(term)),
      );
    if (sort === 'title') rows.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
    if (sort === 'recent') {
      const history = getContext().get('history')?.snapshot() ?? [];
      const positions = new Map<string, number>();
      for (const {contextTitle, playedAt} of history) {
        if (contextTitle && !positions.has(contextTitle)) positions.set(contextTitle, playedAt);
      }
      rows.sort((a, b) => (positions.get(b.title) ?? 0) - (positions.get(a.title) ?? 0));
    }
    if (sourceFilter === '' && !term)
      rows.unshift({
        id: 'all-favorites',
        title: '全部喜爱',
        subtitle: '跨音源',
        source: {id: allFavoritesSourceId, name: '回听'},
        image: undefined,
        open: () =>
          this.props.navigation.navigate('PlaylistPage', {
            sourceId: allFavoritesSourceId,
            id: 'all',
            title: '全部喜爱',
          }),
      } as (typeof rows)[number]);
    const account = this.props.accounts.find((item) => item.id === selected?.id);
    const needsLogin = account && !account.snapshot().loginProfile;
    const error = selected && !needsLogin ? this.props.errors.get(selected.id) : undefined;
    const creatable = destinations.filter((item) => {
      if (this.state.createFor && item.id !== this.state.createFor) return false;
      const account = this.props.accounts.find((entry) => entry.id === item.id);
      return item.create && (!account || !!account.snapshot().loginProfile);
    });
    return (
      <View style={styles.root}>
        {sourceFilter === undefined && (
          <SourceFilterBar
            sources={destinations}
            selected={selected?.id}
            onChange={(id) => this.setState({selected: id})}
          />
        )}
        {this.props.header}
        <FlatList
          key={selection + '/' + Number(!!grid)}
          numColumns={grid ? 2 : 1}
          data={rows}
          keyExtractor={({id}) => id}
          contentContainerStyle={[styles.content, grid && styles.gridContent]}
          refreshing={this.state.refreshing}
          onRefresh={() => void this.refresh()}
          ListHeaderComponent={
            <View style={styles.header}>
              <View style={styles.playlistHeader}>
                {needsLogin ? (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.add}
                    onPress={() => getContext().ui.navigate(account.page)}
                  >
                    <Text style={styles.action}>登录{selected?.name}</Text>
                  </Pressable>
                ) : (
                  sourceFilter === undefined &&
                  (selected ? selected.create : creatable.length > 0) && (
                    <Pressable
                      accessibilityRole="button"
                      style={styles.add}
                      onPress={() => this.setState({showModal: true, createFor: selected?.id})}
                    >
                      <Text style={styles.action}>新建歌单</Text>
                    </Pressable>
                  )
                )}
              </View>
              {error && selected && (
                <View>
                  <Text accessibilityRole="alert" style={styles.error}>
                    {error}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    style={styles.add}
                    onPress={() => void this.retrySource(selected.id)}
                  >
                    <Text style={styles.action}>{locales.RETRY_ACCOUNT}</Text>
                  </Pressable>
                </View>
              )}
              {!selection &&
                destinations.map((source) => {
                  const reason = this.props.errors.get(source.id);
                  if (!reason) return null;
                  return (
                    <Pressable
                      key={source.id}
                      accessibilityRole="button"
                      onPress={() => void this.retrySource(source.id)}
                    >
                      <Text style={styles.error}>
                        {source.name} · {reason} · 重试
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
          }
          ListEmptyComponent={
            error || needsLogin ? undefined : (
              <EmptyState icon="playlist-music" title={term ? '没有匹配的歌单' : '暂无歌单'} />
            )
          }
          renderItem={({item}) => {
            const isAllFavorites = item.source.id === allFavoritesSourceId;
            const subtitle = [item.subtitle, !selected && !isAllFavorites && item.source.name]
              .filter(Boolean)
              .join(' · ');
            const favArt = isAllFavorites ? (
              <View style={[grid ? styles.favGridCover : styles.favRowCover, styles.favArt]}>
                <Icon name="heart" size={grid ? 44 : 22} color="#fff" />
              </View>
            ) : undefined;
            return grid ? (
              <LibraryGridTile
                title={item.title}
                subtitle={subtitle}
                artwork={item.image}
                cover={favArt}
                open={item.open}
                onLongPress={item.remove}
              />
            ) : (
              <MediaRow
                title={item.title}
                subtitle={subtitle}
                artwork={item.image}
                leading={favArt}
                onPress={item.open}
                onLongPress={item.remove}
              />
            );
          }}
        />
        {this.state.showModal && creatable.length > 0 && (
          <CreatePlaylist
            destinations={creatable}
            initialSource={selected?.id}
            closeModal={() => {
              this.setState({showModal: false});
              this.props.onCreateClose?.();
            }}
            createPL={this.createPL}
          />
        )}
      </View>
    );
  }
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    root: {flex: 1},
    content: {paddingHorizontal: 20, paddingBottom: 16},
    gridContent: {paddingHorizontal: 15},
    header: {paddingHorizontal: 0},
    favArt: {backgroundColor: themeColors.accent},
    favRowCover: {
      width: 46,
      height: 46,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    favGridCover: {
      width: '100%',
      aspectRatio: 1,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    playlistHeader: {alignItems: 'flex-end'},
    add: {minHeight: 48, justifyContent: 'center', paddingHorizontal: 6},
    action: {color: themeColors.accent, fontWeight: '600'},
    empty: {color: themeColors.secondaryText, padding: 12},
    error: {color: themeColors.danger, paddingVertical: 8},
  }),
);
