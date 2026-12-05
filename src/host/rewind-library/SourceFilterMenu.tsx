// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {StyleSheet, View} from 'react-native';
import {Menu, MenuOption, MenuOptions, MenuTrigger} from 'react-native-popup-menu';
import Icon from '../shared/rewind-ui/components/Icon';
import Text from '../shared/rewind-ui/components/Text';
import locales from '../shared/rewind-ui/locales';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';

export default function SourceFilterMenu({
  sources,
  selected,
  onChange,
}: {
  sources: readonly {id: string; name: string}[];
  selected?: string;
  onChange(id: string): void;
}) {
  const colors = useDisplayColors();
  if (sources.length < 2) return null;

  const all = {id: '', name: locales.SEARCH_ALL_SOURCES};
  const active = sources.find(({id}) => id === selected) ?? all;
  return (
    <Menu style={styles.menu}>
      <MenuTrigger
        accessibilityRole="button"
        accessibilityLabel={`${locales.SOURCES} · ${active.name}`}
        customStyles={{triggerWrapper: styles.trigger}}
      >
        <Text style={styles.name}>{active.name}</Text>
        <Icon name="chevron-down" size={18} color={colors.secondaryText} />
      </MenuTrigger>
      <MenuOptions
        customStyles={{optionsContainer: [styles.options, {backgroundColor: colors.elevated}]}}
      >
        {[all, ...sources].map(({id, name}) => (
          <MenuOption
            key={id}
            accessibilityRole="button"
            accessibilityLabel={name}
            customStyles={{optionTouchable: {accessibilityState: {selected: id === active.id}}}}
            onSelect={() => onChange(id)}
          >
            <View style={styles.option}>
              <Text style={styles.name}>{name}</Text>
              {id === active.id && <Icon name="check" size={18} color={colors.accent} />}
            </View>
          </MenuOption>
        ))}
      </MenuOptions>
    </Menu>
  );
}

const styles = StyleSheet.create({
  menu: {alignSelf: 'flex-start', maxWidth: '100%'},
  trigger: {minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 8},
  name: {flexShrink: 1, fontSize: 14, fontWeight: '600'},
  options: {width: 224, padding: 4, borderRadius: 12},
  option: {minHeight: 44, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 8},
});
