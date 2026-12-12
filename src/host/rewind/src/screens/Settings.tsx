import type {MusicSource} from '@openrewind/music';
import SourceMark from '../../../shared/catalog-ui/SourceMark';
import {sourceIds} from '../../../shared/catalog-ui/services/sourceIds';
import ActionMenu from '../../../shared/rewind-ui/components/ActionMenu';
import {Icon} from '../../../shared/rewind-ui/components';
import {Text} from 'react-native';
import {useSyncExternalStore} from 'react';
import {ActivityIndicator} from 'react-native';
import {Group, Row} from '../features/settings/SettingsList';
import SettingsPage from '../features/settings/SettingsPage';
import {usePreference} from '../features/settings/usePreference';
import {defaultSettings} from '../../../shared/rewind-ui/settings/defaults';
import {
  appearanceOptions,
  readAppearance,
  readLyricFontSize,
  readSettings,
} from '../../../shared/rewind-ui/settings/preferences';
import {useDisplayColors} from '../../../shared/rewind-ui/theme/useDisplayColors';
import Slider from '../../../shared/rewind-ui/components/Slider';
import {emitter} from '../../../shared/rewind-ui/events';
import names from '../../../shared/rewind-ui/events/names';
import keys from '../../../shared/rewind-ui/storage/keys';
import locales from '../../../shared/rewind-ui/locales';
import AudioControls from '../../../shared/rewind-ui/native/audioPlayer';
import {getContext} from '../../../shared/rewind-ui/runtime';
import type {Navigation} from '../../../shared/rewind-ui/navigation/types';
import language, {languageNames} from '../../../shared/rewind-ui/native/language';
import {favoritePolicies} from '../../../music-library/favoritePolicy';
import {useOptionalService} from '../../../shared/rewind-ui/useOptionalService';

const noEvents = () => () => {};

function SourceRow({source}: {source: MusicSource}) {
  const ctx = getContext();
  const account = useSyncExternalStore(
    (notify) => {
      const stop = ctx.catalogAccounts.subscribe(notify);
      return () => void stop();
    },
    () => ctx.catalogAccounts.get(source.id),
  );
  const profile = useSyncExternalStore(
    (notify) => account?.subscribe(notify) ?? noEvents(),
    () => account?.snapshot().loginProfile,
  );
  const local = source.id === sourceIds.local;
  return (
    <Row
      leading={<SourceMark id={source.id} name={source.name} size={26} />}
      title={local ? '设备文件' : source.name}
      value={
        account
          ? profile?.nickname || (profile ? locales.SIGNED_IN_ACCOUNT : locales.SIGNED_OUT)
          : undefined
      }
      onPress={() =>
        local
          ? ctx.rewindUi.navigate('LocalMusic')
          : ctx.rewindUi.navigate('MusicSource', {sourceId: source.id})
      }
    />
  );
}
export default function Settings({navigation}: {navigation: Pick<Navigation, 'goBack'>}) {
  const ctx = getContext();
  const colors = useDisplayColors();
  const favorites = useOptionalService(ctx, 'favoritePolicy');
  const policy = useSyncExternalStore(favorites?.subscribe ?? noEvents, () =>
    favorites?.snapshot(),
  );
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const sources = useSyncExternalStore(
    (listener) => {
      const stop = ctx.sources.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => ctx.sources.list(),
  );
  const {values, save, failure, pending, retry} = usePreference(keys.settings, readSettings, () =>
    emitter.emit(names.SettingsChanged),
  );
  const toggle = (key: keyof typeof defaultSettings, value?: string) =>
    values && (
      <Row
        title={defaultSettings[key].title}
        value={value}
        checked={values[key].on}
        disabled={pending}
        onPress={() =>
          void save({...values, [key]: {...defaultSettings[key], on: !values[key].on}})
        }
      />
    );
  const navigate = ctx.rewindUi.navigate;
  const font = usePreference(keys.lyricFontSize, readLyricFontSize, (value) =>
    emitter.emit(names.LyricFontSizeChanged, value),
  );
  const appearance = usePreference(keys.appearance, readAppearance, () =>
    emitter.emit(names.SettingsChanged),
  );
  return (
    <SettingsPage title="音源与设置" goBack={navigation.goBack}>
      <Group title="我的音源">
        {sources.map((source) => (
          <SourceRow source={source} key={source.id} />
        ))}
        <Row title="插件管理" onPress={() => ctx.ui.navigate('plugins')} />
      </Group>
      {failure ? (
        <Row title={locales.RETRY_ACCOUNT} value={failure} onPress={retry} />
      ) : (
        !values && <ActivityIndicator />
      )}
      <Group title={locales.MUSIC_LIBRARY}>
        {toggle('addPlaylistSongsToLibrary')}
        {toggle('autoSetPlaylistOrder')}
        {ctx.ui.pages().some(({id}) => id === 'OrderPage') && (
          <Row title={locales.PLAYLIST_SOURCE_ORDER} onPress={() => navigate('OrderPage')} />
        )}
        {favorites && (
          <ActionMenu
            label="默认喜爱位置"
            triggerStyle={{
              minHeight: 54,
              backgroundColor: colors.bar,
              borderRadius: 12,
              paddingHorizontal: 14,
              flexDirection: 'row',
              gap: 8,
            }}
            actions={favoritePolicies.map(({value, title}) => ({
              title,
              icon: 'heart-outline',
              selected: value === policy,
              run: () => void favorites.setPolicy(value).catch(ctx.rewindUi.reportError),
            }))}
          >
            <Text style={{flex: 1, color: colors.text, fontSize: 16}}>默认喜爱位置</Text>
            <Text style={{color: colors.secondaryText}}>
              {favoritePolicies.find((item) => item.value === policy)?.title}
            </Text>
            <Icon name="chevron-down" size={18} color={colors.secondaryText} />
          </ActionMenu>
        )}
      </Group>
      <Group title={locales.AUDIO}>
        {sources.some(({supportsQuality}) => supportsQuality) && (
          <Row title={locales.AUDIO_QUALITY} onPress={() => navigate('AudioQuality')} />
        )}
        {toggle('playWithOthers')}
        <Row
          title={locales.EQUALIZER}
          onPress={() => void AudioControls.openEqualizer().catch(ctx.rewindUi.reportError)}
        />
      </Group>
      <Group title={locales.PLAY}>
        {toggle('autoLoadLastPlayedTracks')}
        {toggle('autoErrorNext')}
        <Row title={locales.MUSIC_NOTIFICATION} onPress={() => navigate('MusicNotificationPage')} />
      </Group>
      <Group title={locales.DOWNLOADS_STORAGE}>
        <Row
          title={locales.LIBRARY_DOWNLOADS}
          onPress={() => navigate('LibrarySongs', {category: 'downloads'})}
        />
        <Row title={locales.PLAYBACK_CACHE} onPress={() => navigate('CachePage')} />
      </Group>
      <Group title={locales.DISPLAY_ACCESSIBILITY}>
        {appearance.failure ? (
          <Row title="外观" value={appearance.failure} onPress={appearance.retry} />
        ) : (
          appearance.values && (
            <ActionMenu
              label="外观"
              disabled={appearance.pending}
              triggerStyle={{minHeight: 56, paddingHorizontal: 14, flexDirection: 'row', gap: 8}}
              actions={appearanceOptions.map(({title, value}) => ({
                title,
                icon:
                  value === 'auto'
                    ? 'brightness-6'
                    : value === 'dark'
                      ? 'weather-night'
                      : 'weather-sunny',
                selected: value === appearance.values,
                run: () => void appearance.save(value),
              }))}
            >
              <Text style={{flex: 1, color: colors.text, fontSize: 16}}>外观</Text>
              <Text style={{color: colors.secondaryText}}>
                {appearanceOptions.find(({value}) => value === appearance.values)?.title}
              </Text>
              <Icon name="chevron-down" size={18} color={colors.secondaryText} />
            </ActionMenu>
          )
        )}
        {toggle('increasePlayerContrast')}
        {sources.some(({id}) => id === sourceIds.local) &&
          sources.length > 1 &&
          toggle('matchDeviceLyrics')}
        {font.failure ? (
          <Row title={locales.LYRIC_FONT_SIZE} value={font.failure} onPress={font.retry} />
        ) : (
          font.values !== undefined && (
            <>
              <Row title={locales.LYRIC_FONT_SIZE} value={String(font.values)} />
              <Slider
                accessibilityLabel={locales.LYRIC_FONT_SIZE}
                minimumValue={1}
                maximumValue={36}
                step={1}
                value={font.values}
                disabled={font.pending}
                minimumTrackTintColor={colors.accent}
                maximumTrackTintColor={colors.border}
                thumbTintColor={colors.accent}
                style={{marginHorizontal: 12, minHeight: 48}}
                onSlidingComplete={(value) => void font.save(value)}
              />
            </>
          )
        )}
      </Group>
      <Group title={locales.GENERAL}>
        <Row
          title={locales.LANGUAGE}
          value={languageNames[language.language]}
          onPress={() => navigate('LanguagePage')}
        />
        <Row title={locales.ABOUT} onPress={() => navigate('About')} />
      </Group>
    </SettingsPage>
  );
}
