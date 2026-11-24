// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React from 'react';
import {Alert, FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import type {Dispose} from '@openrewind/music';
import {ListItem} from '../shared/rewind-ui/components';
import icons from '../shared/rewind-ui/theme/icons';
import locales from '../shared/rewind-ui/locales/index';
import playlistFiles from '../shared/rewind-ui/storage/playlistFiles';
import CreatePlaylist from '../playlists/rewind/CreatePlaylist';
import {toast} from '../shared/rewind-ui/native/toast';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import type {Navigation} from '../shared/rewind-ui/navigation/types';
import type {CustomPlaylist} from '../shared/rewind-ui/storage/models';
import type {CatalogAccount} from '../shared/catalog-ui/accounts';
import {getContext} from '../shared/rewind-ui/runtime';

interface Props {
  apisOrder: readonly string[];
  accounts: readonly CatalogAccount[];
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
  {custom: CustomPlaylist[]; showModal: boolean; refreshing: boolean}
> {
  state = {custom: [] as CustomPlaylist[], showModal: false, refreshing: false};
  private active = false;
  private unsubscribe?: Dispose;

  componentDidMount() {
    this.active = true;
    this.unsubscribe = getContext().get('playlists')?.subscribe(this.loadLocalPlaylist);
    void this.loadLocalPlaylist();
  }

  componentWillUnmount() {
    this.active = false;
    void this.unsubscribe?.();
  }

  loadLocalPlaylist = async () => {
    try {
      const {playlists} = await playlistFiles.getPlaylist();
      if (this.active) this.setState({custom: playlists});
    } catch (error) {
      if (this.active) toast('读取歌单失败：' + errorMessage(error));
    }
  };

  createPL = async ({title, img}: {title: string; img: string}) => {
    try {
      const current = await playlistFiles.getPlaylist();
      const playlists = [...current.playlists, {title, img, tracks: []}];
      await playlistFiles.toPlaylist({...current, playlists});
      this.setState({custom: playlists, showModal: false});
    } catch (error) {
      toast('创建歌单失败：' + errorMessage(error));
    }
  };

  deleteLocalPL = async (index: number) => {
    try {
      const current = await playlistFiles.getPlaylist();
      const playlists = current.playlists.filter((_, position) => position !== index);
      await playlistFiles.toPlaylist({...current, playlists});
      this.setState({custom: playlists});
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
        ...this.props.accounts.map(this.props.onRefresh),
      ]);
    } finally {
      if (this.active) this.setState({refreshing: false});
    }
  };

  rows(): LibraryRow[] {
    return this.props.apisOrder.flatMap((source): LibraryRow[] => {
      if (source === 'custom')
        return this.state.custom.map((playlist, index) => ({
          id: 'rewind/' + (playlist.id ?? index),
          title: playlist.title,
          image: playlist.img,
          subtitle: '回听歌单 · ' + playlist.tracks.length + ' 首',
          open: () => this.props.navigation.navigate('CustomPlaylist', {playlist, index}),
          remove: () =>
            Alert.alert(locales.CONFIRM_DELETE_CUSTOM_MIX, locales.CAN_NOT_RECOVER, [
              {text: locales.CANCEL, style: 'cancel'},
              {
                text: locales.CONFIRM,
                style: 'destructive',
                onPress: () => void this.deleteLocalPL(index),
              },
            ]),
        }));
      const account = this.props.accounts.find(({key}) => key === source);
      if (!account?.home) return [];
      const {home} = account;
      const {playlists = [], profile} = account.snapshot();
      return playlists.map((playlist, index) => {
        const item = home.displayPlaylist(playlist);
        return {
          id: source + '/' + (playlist.id ?? playlist.dissid ?? index),
          title: item.title || '未命名歌单',
          image: item.img,
          subtitle: [home.label, item.subtitle].filter(Boolean).join(' · '),
          open: () => home.openPlaylist(playlist, index, profile),
        };
      });
    });
  }

  render() {
    const {ui} = getContext();
    const local = ui.pages('source').find(({id}) => id === 'LocalMusic');
    return (
      <>
        <FlatList
          data={this.rows()}
          keyExtractor={({id}) => id}
          contentContainerStyle={styles.content}
          refreshing={this.state.refreshing}
          onRefresh={() => void this.refresh()}
          ListHeaderComponent={
            <View style={styles.header}>
              <Pressable
                accessibilityRole="button"
                style={styles.link}
                onPress={() => ui.navigate('MusicHistory')}
              >
                <Text style={styles.label}>最近播放</Text>
                <Text style={styles.arrow}>›</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.link}
                onPress={() => ui.navigate('Favs')}
              >
                <Text style={styles.label}>收藏</Text>
                <Text style={styles.arrow}>›</Text>
              </Pressable>
              {local && (
                <Pressable
                  accessibilityRole="button"
                  style={styles.link}
                  onPress={() => ui.navigate(local.id)}
                >
                  <Text style={styles.label}>本地歌曲</Text>
                  <Text style={styles.arrow}>›</Text>
                </Pressable>
              )}
              <View style={[styles.link, styles.playlistHeader]}>
                <Text accessibilityRole="header" style={styles.label}>
                  歌单
                </Text>
                <Pressable
                  accessibilityRole="button"
                  style={styles.add}
                  onPress={() => this.setState({showModal: true})}
                >
                  <Text style={styles.action}>新建歌单</Text>
                </Pressable>
              </View>
            </View>
          }
          ListEmptyComponent={<Text style={styles.empty}>暂无歌单</Text>}
          renderItem={({item}) => (
            <ListItem
              title={item.title}
              subtitle={item.subtitle}
              img={item.image}
              errorIconName={icons.DISC}
              onPress={item.open}
              onLongPress={item.remove}
            />
          )}
        />
        {this.state.showModal && (
          <CreatePlaylist
            showModal
            closeModal={() => this.setState({showModal: false})}
            createPL={this.createPL}
          />
        )}
      </>
    );
  }
}

const styles = StyleSheet.create({
  content: {paddingHorizontal: 12, paddingBottom: 16},
  header: {paddingHorizontal: 8},
  link: {
    minHeight: 52,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#353934',
  },
  playlistHeader: {marginTop: 8},
  label: {color: '#f4f3ee', fontSize: 16, fontWeight: '600'},
  arrow: {color: '#b6beb2', fontSize: 22, marginRight: 4},
  add: {minHeight: 48, justifyContent: 'center', paddingHorizontal: 6},
  action: {color: '#bad8ba', fontWeight: '600'},
  empty: {color: '#b6beb2', padding: 12},
});
