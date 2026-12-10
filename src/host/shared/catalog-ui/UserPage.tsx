// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useDisplayColors} from '../rewind-ui/theme/useDisplayColors';
import {useEffect, useState, useSyncExternalStore} from 'react';
import {ActivityIndicator, FlatList, Linking, StyleSheet, View} from 'react-native';
import type {CatalogPageTarget, SourceUserDetails} from '@openrewind/music';
import {PageContainer, TextButton} from '../rewind-ui/components';
import MediaRow from '../rewind-ui/components/MediaRow';
import Text from '../rewind-ui/components/Text';
import {getContext} from '../rewind-ui/runtime';
import locales from '../rewind-ui/locales';
import type {ScreenProps} from '../rewind-ui/navigation/types';
import {errorMessage} from '../rewind-ui/utils/types';
import UserProfileHeader, {UserProfileAction} from './UserProfileHeader';

type Profile = Awaited<ReturnType<NonNullable<SourceUserDetails['read']>>>;
type Playlists = Awaited<ReturnType<NonNullable<SourceUserDetails['playlists']>>>;

export default function UserPage({route, navigation}: ScreenProps<'UserPage'>) {
  const themeColors = useDisplayColors();

  const ctx = getContext();
  const {id, sourceId} = route.params;
  const source = useSyncExternalStore(
    (listener) => {
      const stop = ctx.sources.subscribe(listener);
      return () => void stop();
    },
    () => ctx.sources.get(sourceId),
  );
  const details = source?.userDetails;
  const [profile, setProfile] = useState<Profile>();
  const [playlists, setPlaylists] = useState<Playlists>();
  const [profileError, setProfileError] = useState<string>();
  const [playlistError, setPlaylistError] = useState<string>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    setProfile(undefined);
    setPlaylists(undefined);
    setProfileError(undefined);
    setPlaylistError(undefined);
    if (!details) return;
    const request = new AbortController();
    const {signal} = request;
    void details.read?.(id, signal).then(
      (value) => {
        if (!signal.aborted) setProfile(value);
      },
      (error: unknown) => {
        if (!signal.aborted) setProfileError(errorMessage(error));
      },
    );
    void details.playlists?.(id, signal).then(
      (value) => {
        if (!signal.aborted) setPlaylists(value);
      },
      (error: unknown) => {
        if (!signal.aborted) setPlaylistError(errorMessage(error));
      },
    );
    return () => request.abort();
  }, [attempt, details, id]);
  const webUrl = details?.webUrl?.(id);
  const error = profileError ?? playlistError;
  const loading = (!!details?.read && !profile) || (!!details?.playlists && !playlists);
  const open = (target: CatalogPageTarget) => ctx.ui.navigate(target.id, target.params);
  return (
    <PageContainer title="用户资料" goBack={navigation.goBack}>
      {source && details ? (
        <FlatList
          data={playlists}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={
            <>
              <UserProfileHeader
                name={profile?.title ?? route.params.title}
                avatar={profile?.artwork ?? route.params.artwork}
                subtitle={profile?.subtitle ?? route.params.subtitle}
                source={source.name}
              >
                {profile?.actions
                  ?.filter((item) => !item.subtitle)
                  .map((item) => (
                    <UserProfileAction
                      key={item.page.id}
                      label={item.title}
                      onPress={() => open(item.page)}
                    />
                  ))}
                {webUrl && (
                  <UserProfileAction
                    label={'打开 ' + source.name + ' 主页'}
                    link
                    onPress={() => void Linking.openURL(webUrl).catch(ctx.rewindUi.reportError)}
                  />
                )}
              </UserProfileHeader>
              {profile?.actions
                ?.filter((item) => item.subtitle)
                .map((item) => (
                  <MediaRow
                    key={item.page.id}
                    title={item.title}
                    subtitle={item.subtitle}
                    onPress={() => open(item.page)}
                  />
                ))}
            </>
          }
          renderItem={({item}) => (
            <MediaRow
              title={item.title}
              artwork={item.artwork}
              subtitle={item.subtitle}
              onPress={() => open(item.page)}
              moreIcon="vector-intersection"
              moreLabel={item.action?.title}
              onMorePress={item.action ? () => open(item.action!.page) : undefined}
            />
          )}
          contentContainerStyle={styles.content}
          ListFooterComponent={
            error ? (
              <View style={styles.status}>
                <Text accessibilityRole="alert" selectable>
                  {error}
                </Text>
                <TextButton
                  text={locales.RETRY_ACCOUNT}
                  onPress={() => retry((value) => value + 1)}
                />
              </View>
            ) : loading ? (
              <ActivityIndicator style={styles.status} color={themeColors.accent} />
            ) : playlists?.length === 0 ? (
              <Text style={styles.status}>暂无公开歌单</Text>
            ) : undefined
          }
        />
      ) : (
        <Text style={styles.status}>{locales.FAVORITE_SOURCE_DISABLED}</Text>
      )}
    </PageContainer>
  );
}

const styles = StyleSheet.create({
  content: {paddingHorizontal: 20, paddingBottom: 16},
  status: {alignItems: 'center', padding: 20, gap: 8},
});
