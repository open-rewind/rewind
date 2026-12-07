import type {ReactNode} from 'react';
import {ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {Icon, PageContainer} from '../rewind-ui/components';
import ActionMenu from '../rewind-ui/components/ActionMenu';
import Text from '../rewind-ui/components/Text';
import locales from '../rewind-ui/locales';
import type {NeteaseAccount} from '../rewind-ui/storage/models';
import icons from '../rewind-ui/theme/icons';
import {palette} from '../rewind-ui/theme/constants';

interface Props {
  title: string;
  session?: NeteaseAccount | null;
  sessionError?: string;
  activity?: string;
  loginLabel: string;
  goBack(): void;
  login(): void;
  logout(): void;
  retrySession(): void;
  children?: ReactNode;
  preferences?: ReactNode;
}

export default function AccountPage({
  title,
  session,
  sessionError,
  activity,
  loginLabel,
  goBack,
  login,
  logout,
  retrySession,
  children,
  preferences,
}: Props) {
  const busy = Boolean(activity);
  return (
    <PageContainer title={title} goBack={goBack}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.section}>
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
                <AccountAction label="切换账号" primary disabled={busy} onPress={login} />
                <ActionMenu
                  disabled={busy}
                  label={locales.MORE_ACTIONS}
                  triggerStyle={styles.menu}
                  actions={[
                    {
                      title: locales.LOG_OUT,
                      icon: 'logout',
                      confirmation: title + ' · ' + locales.CONFIRM_ACCOUNT_LOGOUT,
                      run: logout,
                    },
                  ]}
                >
                  <Icon name={icons.DOTS_VERTICAL} size={22} />
                </ActionMenu>
              </View>
            ) : session === null ? (
              <AccountAction label={loginLabel} primary disabled={busy} onPress={login} />
            ) : null}
            {activity && (
              <View style={styles.progress}>
                <ActivityIndicator color={palette.accent} />
                <Text accessibilityLiveRegion="polite" style={styles.detail}>
                  {activity}
                </Text>
              </View>
            )}
          </View>
        </View>
        {preferences}
      </ScrollView>
      {children}
    </PageContainer>
  );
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
  menu: {backgroundColor: palette.elevated},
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
