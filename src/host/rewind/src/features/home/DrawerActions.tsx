import {useSyncExternalStore} from 'react';
import {View, StyleSheet} from 'react-native';
import {PluginView} from '@openrewind/core';
import DrawerRow from '../../../../shared/catalog-ui/DrawerRow';
import locales from '../../../../shared/rewind-ui/locales';
import icons from '../../../../shared/rewind-ui/theme/icons';
import {getContext} from '../../../../shared/rewind-ui/runtime';

interface Props {
  about(): void;
  settings(): void;
  onClose(): void;
  timer(): void;
  feature(): void;
}

export default function DrawerActions({about, settings, onClose, timer, feature}: Props) {
  const {ui} = getContext();
  useSyncExternalStore(
    (listener) => ui.subscribe(listener),
    () => ui.getRevision(),
  );
  return (
    <View style={styles.container}>
      {ui.entries('rewind.drawer').map((entry) => (
        <PluginView key={entry.id} entry={entry} params={{onClose}} />
      ))}
      <DrawerRow title={locales.COUNTDOWN} icon={icons.TIMER} onPress={timer} />
      <DrawerRow title={locales.FEATURE} icon={icons.FLASK_EMPTY_OUTLINE} onPress={feature} />
      <DrawerRow title={locales.SETTING} icon={icons.COG_OUTLINE} onPress={settings} />
      <DrawerRow title={locales.ABOUT} icon={icons.INFORMATION_OUTLINE} onPress={about} />
      {ui
        .pages('menu')
        .filter(({id}) => id !== 'rewind.home')
        .map((page) => (
          <DrawerRow
            key={page.id}
            title={page.title}
            icon="puzzle-outline"
            onPress={() => {
              ui.navigate(page.id);
              onClose();
            }}
          />
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {width: '100%', alignSelf: 'flex-start', height: '100%', paddingLeft: 20},
});
