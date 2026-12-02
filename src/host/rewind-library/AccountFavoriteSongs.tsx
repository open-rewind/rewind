// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useSyncExternalStore} from 'react';
import {ActivityIndicator, FlatList, Pressable, Text} from 'react-native';
import type {Context} from '@openrewind/core';
import type {SourceFavorites, Track} from '@openrewind/music';
import type {CatalogAccount} from '../shared/catalog-ui/accounts';
import {emitter} from '../shared/rewind-ui/events';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import {palette} from '../shared/rewind-ui/theme/constants';
import MediaRow from '../shared/rewind-ui/components/MediaRow';
import {fromTrack} from '../shared/catalog-ui/services/cordisTracks';
import {showTrackDetails} from '../shared/rewind-ui/modals/commands';
import {trackKey} from '../music-library';

interface Props {
  ctx: Context;
  account: CatalogAccount;
  favorites: SourceFavorites;
}
export default function AccountFavoriteSongs(props: Props) {
  const {account, ctx} = props;
  const profile = useSyncExternalStore(account.subscribe, account.snapshot).loginProfile;
  if (profile?.userId == null)
    return (
      <Pressable accessibilityRole="button" onPress={() => ctx.ui.navigate(account.page)}>
        <Text style={{padding: 20, color: palette.accent}}>
          登录{ctx.sources.get(account.id)?.name}
        </Text>
      </Pressable>
    );
  return <Songs key={String(profile.userId)} {...props} accountId={String(profile.userId)} />;
}

class Songs extends React.PureComponent<Props & {accountId: string}> {
  state = {tracks: [] as readonly Track[], next: 0 as number | undefined, loading: true, error: ''};
  private request?: AbortController;
  private stop?: () => void;
  componentDidMount() {
    this.stop = emitter.addListener('FavoriteChanged', ({sourceId, accountId}) => {
      if (sourceId === this.props.account.id && accountId === this.props.accountId)
        void this.load(true);
    }).remove;
    void this.load(true);
  }
  componentDidUpdate(previous: Readonly<Props>) {
    if (this.props.favorites !== previous.favorites) void this.load(true);
  }
  componentWillUnmount() {
    this.request?.abort();
    this.stop?.();
  }
  load = async (reset: boolean) => {
    const offset = reset ? 0 : this.state.next;
    if (offset == null || (!reset && this.request)) return;
    this.request?.abort();
    const request = new AbortController();
    this.request = request;
    this.setState({loading: true, error: '', ...(reset ? {tracks: [], next: 0} : {})});
    try {
      const page = await this.props.favorites.list({
        offset,
        signal: request.signal,
        accountId: this.props.accountId,
      });
      if (!request.signal.aborted)
        this.setState((state: typeof this.state) => {
          const tracks = new Map(state.tracks.map((track) => [trackKey(track.ref), track]));
          for (const track of page.tracks) tracks.set(trackKey(track.ref), track);
          return {tracks: [...tracks.values()], next: page.next};
        });
    } catch (error) {
      if (!request.signal.aborted) this.setState({error: errorMessage(error)});
    } finally {
      if (this.request === request && !request.signal.aborted) {
        this.request = undefined;
        this.setState({loading: false});
      }
    }
  };
  render() {
    const {tracks, error, loading} = this.state;
    const {ctx} = this.props;
    return (
      <FlatList
        data={tracks}
        keyExtractor={(track) => trackKey(track.ref)}
        contentContainerStyle={{paddingHorizontal: 20}}
        refreshing={loading && !tracks.length}
        onRefresh={() => void this.load(true)}
        onEndReached={() => {
          if (!error) void this.load(false);
        }}
        ListEmptyComponent={
          !loading && !error ? (
            <Text style={{padding: 16, color: palette.secondaryText}}>暂无喜爱歌曲</Text>
          ) : undefined
        }
        ListFooterComponent={
          error ? (
            <Pressable accessibilityRole="button" onPress={() => void this.load(false)}>
              <Text style={{color: palette.accent, padding: 16}}>{error} · 重试</Text>
            </Pressable>
          ) : loading && tracks.length ? (
            <ActivityIndicator />
          ) : undefined
        }
        renderItem={({item, index}) => (
          <MediaRow
            title={item.title}
            subtitle={item.artists.join(' / ')}
            artwork={item.artwork}
            moreLabel={'更多操作 · ' + item.title}
            onMorePress={() => {
              const song = fromTrack(item);
              showTrackDetails({song, api: song.api});
            }}
            onPress={() => {
              ctx.queue.replace(tracks, index);
              void ctx.playback.play().catch(ctx.rewindUi.reportError);
            }}
          />
        )}
      />
    );
  }
}
