// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState} from 'react';
import {ActivityIndicator, FlatList, StyleSheet, View} from 'react-native';
import {ListItem, PageContainer, TextButton} from '../../../src/host/shared/rewind-ui/components';
import Text from '../../../src/host/shared/rewind-ui/components/Text';
import {palette} from '../../../src/host/shared/rewind-ui/theme/constants';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import locales from '../../../src/host/shared/rewind-ui/locales';
import {Netease} from '../../../src/host/shared/catalog-ui/services';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
import UserProfileHeader, {
  UserProfileAction,
} from '../../../src/host/shared/catalog-ui/UserProfileHeader';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
import type {ScreenProps, UserProfile} from '../../../src/host/shared/rewind-ui/navigation/types';
import type {Playlist} from '../../../src/host/shared/rewind-ui/storage/models';

export default function UserInfo({route, navigation}: ScreenProps<'UserInfo'>) {
  const {userId} = route.params;
  const [profile, setProfile] = useState<UserProfile>();
  const [playlist, setPlaylist] = useState<Playlist[]>();
  const [stats, setStats] = useState<{count: number; visible: boolean}>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    const api = Netease.withSignal(request.signal);
    setError(undefined);
    void (async () => {
      const response = await api.user_detail(userId);
      request.signal.throwIfAborted();
      if (!response?.profile)
        throw new Error(
          response?.code === 301 ? locales.NETEASE_NOT_LOGIN : response?.message || locales.ERROR,
        );
      const {profile: user, listenSongs, peopleCanSeeMyPlayRecord} = response;
      setProfile({...user, userId: user.userId ?? userId});
      setStats(
        listenSongs == null ? undefined : {count: listenSongs, visible: !!peopleCanSeeMyPlayRecord},
      );
      const playlists = await api.user_playlist(userId);
      request.signal.throwIfAborted();
      if (!playlists?.playlist) throw new Error(playlists?.message || '用户歌单读取失败');
      setPlaylist(playlists.playlist);
    })().catch((reason: unknown) => {
      if (!request.signal.aborted) setError(errorMessage(reason));
    });
    return () => request.abort();
  }, [attempt, userId]);
  return (
    <PageContainer title="用户资料" goBack={navigation.goBack}>
      <FlatList
        data={playlist}
        keyExtractor={(item, index) => String(item.id ?? index)}
        ListHeaderComponent={
          profile && (
            <>
              <UserProfileHeader
                name={profile.nickname}
                avatar={profile.avatarUrl}
                source={locales.NETEASE_MUSIC}
                subtitle={profile.signature}
              >
                <UserProfileAction
                  label="关注与粉丝"
                  onPress={() => navigation.navigate('FollowPage', {profile})}
                />
              </UserProfileHeader>
              {stats?.visible && (
                <ListItem
                  img={null}
                  errorIconName={icons.CHART_BAR}
                  title={locales.LISTEN_RECORD}
                  subtitle={`${stats.count} ${locales.SONG_COUNT}`}
                  onPress={() => navigation.navigate('ListenRecord', {profile})}
                />
              )}
            </>
          )
        }
        renderItem={({item}) => (
          <ListItem
            img={neteaseArtwork(item.coverImgUrl, 200) ?? null}
            title={item.name}
            subtitle={`${item.trackCount} ${locales.SONG_COUNT}`}
            onPress={() => navigation.navigate('Playlist', {playlist: item, api: 'netEase'})}
            rightIcon={{
              name: icons.INTERSECTION,
              size: 22,
              onPress: () => navigation.navigate('PlaylistIntersection', {item}),
            }}
          />
        )}
        ListFooterComponent={
          error ? (
            <View style={styles.status}>
              <Text accessibilityRole="alert">{error}</Text>
              <TextButton text={locales.RETRY_ACCOUNT} onPress={() => setAttempt(attempt + 1)} />
            </View>
          ) : !playlist ? (
            <ActivityIndicator style={styles.status} color={palette.accent} />
          ) : !playlist.length ? (
            <Text style={styles.empty}>暂无公开歌单</Text>
          ) : undefined
        }
      />
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  status: {alignItems: 'center', padding: 20, gap: 12},
  empty: {padding: 20, textAlign: 'center', color: palette.secondaryText},
});
