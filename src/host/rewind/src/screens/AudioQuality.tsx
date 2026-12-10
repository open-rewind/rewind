// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {ActivityIndicator} from 'react-native';
import {Group, Row} from '../features/settings/SettingsList';
import SettingsPage from '../features/settings/SettingsPage';
import {usePreference} from '../features/settings/usePreference';
import {readQuality, qualityKey} from '../../../shared/rewind-ui/settings/audioQuality';
import locales from '../../../shared/rewind-ui/locales';
import type {Navigation} from '../../../shared/rewind-ui/navigation/types';

const purposes = [
  ['cellular', locales.CELLULAR_STREAMING],
  ['wifi', locales.WIFI_STREAMING],
  ['download', locales.DOWNLOAD_QUALITY],
] as const;
const levels = [
  ['standard', locales.STANDARD_QUALITY],
  ['high', locales.HIGH_QUALITY],
] as const;

export default function AudioQuality({navigation}: {navigation: Pick<Navigation, 'goBack'>}) {
  const {values, save, failure, pending, retry} = usePreference(qualityKey, readQuality);
  return (
    <SettingsPage title={locales.AUDIO_QUALITY} goBack={navigation.goBack}>
      {failure ? (
        <Row title={locales.RETRY_ACCOUNT} value={failure} onPress={retry} />
      ) : (
        !values && <ActivityIndicator />
      )}
      {values &&
        purposes.map(([purpose, title]) => (
          <Group key={purpose} title={title}>
            {levels.map(([level, label]) => (
              <Row
                key={level}
                title={label}
                selected={values[purpose] === level}
                disabled={pending}
                onPress={() => void save({...values, [purpose]: level})}
              />
            ))}
          </Group>
        ))}
    </SettingsPage>
  );
}
