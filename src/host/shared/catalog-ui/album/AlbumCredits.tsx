// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useState} from 'react';
import {Pressable, StyleSheet, Text, View, useColorScheme} from 'react-native';
import {ALL_ENTITIES, EntityDecoder} from '@nodable/entities';
import locales from '../../rewind-ui/locales';
import {displayColors} from '../../rewind-ui/theme/artworkColors';

const decoder = new EntityDecoder({namedEntities: ALL_ENTITIES});
const previewLines = 4;

function albumText(value?: string | null) {
  return decoder
    .decode(value ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p>/gi, '\n\n')
    .replace(/<\/?p>/gi, '')
    .replace(/\r\n?/g, '\n')
    .trim();
}

function AlbumDescription({
  text,
  colors,
}: {
  text: string;
  colors: ReturnType<typeof displayColors>;
}) {
  const [overflows, setOverflows] = useState(false);
  const [expanded, setExpanded] = useState(false);
  return (
    <View>
      <Text
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={[styles.description, styles.measure]}
        onTextLayout={({nativeEvent}) => setOverflows(nativeEvent.lines.length > previewLines)}
      >
        {text}
      </Text>
      <Text
        selectable
        numberOfLines={overflows && expanded ? undefined : previewLines}
        style={[styles.description, {color: colors.text}]}
      >
        {text}
      </Text>
      {overflows && (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{expanded}}
          onPress={() => setExpanded(!expanded)}
          style={({pressed}) => [styles.toggle, pressed && styles.pressed]}
        >
          <Text style={[styles.toggleText, {color: colors.accent}]}>
            {expanded ? locales.COLLAPSE_ALBUM_DESCRIPTION : locales.EXPAND_ALBUM_DESCRIPTION}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

export default function AlbumCredits({
  publishTime,
  company,
  description,
}: {
  publishTime?: string | null;
  company?: string | null;
  description?: string | null;
}) {
  const colors = displayColors(useColorScheme() === 'light');
  const date = publishTime?.trim();
  const label = albumText(company);
  const text = albumText(description);
  if (!date && !label && !text) return null;
  return (
    <View style={styles.footer}>
      {!!(date || label) && (
        <View style={styles.metadata}>
          {!!date && (
            <Text selectable style={[styles.credit, {color: colors.secondaryText}]}>
              {locales.ALBUM_RELEASE_DATE} · {date}
            </Text>
          )}
          {!!label && (
            <Text selectable style={[styles.credit, {color: colors.secondaryText}]}>
              {locales.ALBUM_RECORD_LABEL} · {label}
            </Text>
          )}
        </View>
      )}
      {!!text && <AlbumDescription key={text} text={text} colors={colors} />}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {paddingHorizontal: 20, paddingVertical: 18, gap: 12},
  metadata: {gap: 3},
  credit: {fontSize: 13},
  description: {fontSize: 15, lineHeight: 23},
  measure: {position: 'absolute', top: 0, left: 0, right: 0, opacity: 0},
  toggle: {alignSelf: 'flex-start', justifyContent: 'center', minHeight: 48},
  toggleText: {fontSize: 15, fontWeight: '600'},
  pressed: {opacity: 0.72},
});
