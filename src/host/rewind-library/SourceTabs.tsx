import {Pressable, StyleSheet, Text, View} from 'react-native';
import {palette} from '../shared/rewind-ui/theme/constants';

export function ChoiceRow<K extends string>({
  options,
  value,
  onSelect,
}: {
  options: Record<K, string>;
  value: K;
  onSelect(value: K): void;
}) {
  return (
    <View style={styles.choices}>
      {(Object.keys(options) as K[]).map((key) => {
        const selected = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{selected}}
            accessibilityLabel={options[key]}
            onPress={() => onSelect(key)}
            style={({pressed}) => [
              styles.choice,
              styles.source,
              selected && styles.selectedSource,
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.label, selected && styles.sourceText]}>{options[key]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  choices: {flexDirection: 'row', marginBottom: 8, marginHorizontal: 20, gap: 8},
  choice: {minHeight: 48, flex: 1, alignItems: 'center', justifyContent: 'center', padding: 6},
  source: {backgroundColor: palette.surface, borderRadius: 12},
  selectedSource: {backgroundColor: palette.accent},
  label: {color: palette.secondaryText, fontSize: 15, textAlign: 'center'},
  sourceText: {color: palette.onAccent, fontWeight: '700'},
  pressed: {opacity: 0.7},
});
