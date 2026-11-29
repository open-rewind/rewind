import type {ReactNode} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {Icon, PageContainer} from '../rewind-ui/components';
import Text from '../rewind-ui/components/Text';
import locales from '../rewind-ui/locales';
import type {NeteaseAccount} from '../rewind-ui/storage/models';
import icons from '../rewind-ui/theme/icons';
import {palette} from '../rewind-ui/theme/constants';
import {playlistUsers, samePlaylistUser, type CatalogAccountState} from './accounts';

interface Props {
  title: string;
  account: Readonly<CatalogAccountState>;
  session?: NeteaseAccount | null;
  sessionError?: string;
  activity?: string;
  loginLabel: string;
  goBack(): void;
  login(): void;
  logout(switchAccount?: boolean): void;
  retrySession(): void;
  findUsers(): void;
  select(profile: NeteaseAccount): void;
  remove(profile: NeteaseAccount): void;
  refresh(profile: NeteaseAccount): void;
  openProfile?(profile: NeteaseAccount): void;
  children?: ReactNode;
}

export default function AccountPage({
  title,
  account,
  session,
  sessionError,
  activity,
  loginLabel,
  goBack,
  login,
  logout,
  retrySession,
  findUsers,
  select,
  remove,
  refresh,
  openProfile,
  children,
}: Props) {
  const selected = account.profile;
  const others = playlistUsers(account).filter(
    (profile) => !samePlaylistUser(profile, selected) && !samePlaylistUser(profile, session),
  );
  const busy = Boolean(activity);
  return (
    <PageContainer title={title} goBack={goBack}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>
            {locales.SIGNED_IN_ACCOUNT}
          </Text>
          <View style={styles.card}>
            {session ? (
              <Profile profile={session} />
            ) : (
              <Text accessibilityLiveRegion="polite" style={styles.detail}>
                {sessionError ??
                  (session === undefined ? locales.CHECKING_ACCOUNT : locales.SIGNED_OUT)}
              </Text>
            )}
            {sessionError ? (
              <View style={styles.actions}>
                <AccountAction
                  label={locales.RETRY_ACCOUNT}
                  disabled={busy}
                  onPress={retrySession}
                />
                <AccountAction label={loginLabel} primary disabled={busy} onPress={login} />
              </View>
            ) : session ? (
              <View style={styles.actions}>
                {!samePlaylistUser(session, selected) && (
                  <AccountAction
                    label={locales.SHOW_MY_PLAYLISTS}
                    disabled={busy}
                    onPress={() => select(session)}
                  />
                )}
                <AccountAction
                  label={locales.SWITCH_LOGIN_ACCOUNT}
                  disabled={busy}
                  onPress={() =>
                    confirm(
                      locales.CONFIRM_SWITCH_LOGIN_ACCOUNT,
                      locales.SWITCH_LOGIN_ACCOUNT,
                      () => logout(true),
                    )
                  }
                />
                <AccountAction
                  label={locales.LOG_OUT}
                  disabled={busy}
                  onPress={() => confirm(locales.CONFIRM_ACCOUNT_LOGOUT, locales.LOG_OUT, logout)}
                />
              </View>
            ) : session === null ? (
              <AccountAction label={loginLabel} primary disabled={busy} onPress={login} />
            ) : null}
          </View>
        </View>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>
            {locales.HOME_PLAYLISTS}
          </Text>
          <View style={styles.card}>
            {selected ? (
              <>
                <Profile profile={selected} detail={locales.CURRENT_PLAYLIST_USER} />
                <View style={styles.actions}>
                  <AccountAction
                    label={locales.REFRESH_PLAYLISTS}
                    disabled={busy}
                    onPress={() => refresh(selected)}
                  />
                  {openProfile && (
                    <AccountAction
                      label={locales.VIEW_ACCOUNT_PROFILE}
                      disabled={busy}
                      onPress={() => openProfile(selected)}
                    />
                  )}
                  <AccountAction
                    label={locales.REMOVE}
                    disabled={busy}
                    onPress={() =>
                      confirm(locales.CONFIRM_REMOVE_PLAYLIST_USER, locales.REMOVE, () =>
                        remove(selected),
                      )
                    }
                  />
                </View>
              </>
            ) : (
              <Text style={styles.detail}>{locales.NO_PLAYLIST_USER}</Text>
            )}
            <AccountAction
              label={locales.FIND_PUBLIC_PLAYLISTS}
              disabled={busy}
              onPress={findUsers}
            />
            {activity && (
              <View style={styles.progress}>
                <ActivityIndicator color={palette.accent} />
                <Text accessibilityLiveRegion="polite" style={styles.detail}>
                  {activity}
                </Text>
              </View>
            )}
            {others.map((profile) => (
              <View key={String(profile.userId)} style={styles.saved}>
                <Profile profile={profile} detail={profile.signature} />
                <View style={styles.actions}>
                  <AccountAction
                    label={locales.SWITCH_PLAYLIST_USER}
                    accessibilityLabel={`${locales.SWITCH_PLAYLIST_USER} · ${profile.nickname || profile.userId}`}
                    disabled={busy}
                    onPress={() => select(profile)}
                  />
                  {openProfile && (
                    <AccountAction
                      label={locales.VIEW_ACCOUNT_PROFILE}
                      disabled={busy}
                      onPress={() => openProfile(profile)}
                    />
                  )}
                  <AccountAction
                    label={locales.REMOVE}
                    disabled={busy}
                    onPress={() => remove(profile)}
                  />
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
      {children}
    </PageContainer>
  );
}

function confirm(title: string, label: string, onPress: () => void) {
  Alert.alert(title, undefined, [
    {text: locales.CANCEL, style: 'cancel'},
    {text: label, onPress, style: 'destructive'},
  ]);
}

function Profile({profile, detail}: {profile: NeteaseAccount; detail?: string}) {
  return (
    <View style={styles.profile}>
      {profile.avatarUrl ? (
        <Image source={{uri: profile.avatarUrl}} style={styles.avatar} />
      ) : (
        <View style={styles.avatar}>
          <Icon name={icons.ACCOUNT} size={22} />
        </View>
      )}
      <View style={styles.identity}>
        <Text style={styles.name}>{profile.nickname || profile.userId}</Text>
        {detail && (
          <Text style={styles.detail} numberOfLines={2}>
            {detail}
          </Text>
        )}
      </View>
    </View>
  );
}

export function AccountAction({
  label,
  accessibilityLabel,
  onPress,
  disabled,
  primary,
  busy,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress(): void;
  disabled?: boolean;
  primary?: boolean;
  busy?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{disabled, busy}}
      disabled={disabled}
      onPress={onPress}
      style={({pressed}) => [
        styles.button,
        primary && styles.primary,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <Text style={[styles.buttonLabel, primary && styles.primaryLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {padding: 20, gap: 24},
  section: {gap: 8},
  heading: {fontSize: 14, fontWeight: '600', marginLeft: 4, color: palette.secondaryText},
  card: {padding: 16, gap: 12, borderRadius: 16, backgroundColor: palette.surface},
  profile: {flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40},
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.elevated,
  },
  identity: {flex: 1, gap: 4},
  name: {fontSize: 16, fontWeight: '600', color: palette.text},
  detail: {fontSize: 14, color: palette.secondaryText},
  saved: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    paddingTop: 12,
    gap: 8,
  },
  actions: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  progress: {flexDirection: 'row', alignItems: 'center', gap: 8},
  button: {
    minHeight: 48,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    justifyContent: 'center',
    backgroundColor: palette.elevated,
  },
  buttonLabel: {fontSize: 15, fontWeight: '500', textAlign: 'center', color: palette.text},
  primary: {backgroundColor: palette.accent},
  primaryLabel: {color: palette.onAccent, fontWeight: '600'},
  dimmed: {opacity: 0.55},
});
