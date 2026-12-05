// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useRef, useState, useSyncExternalStore} from 'react';
import {Pressable, StyleSheet} from 'react-native';
import type {Context} from '@openrewind/core';
import type {LibraryCollection} from '../music-library/collections';
import {useOptionalService} from '../shared/rewind-ui/useOptionalService';
import Icon from '../shared/rewind-ui/components/Icon';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';

const noEvents = () => () => {};

export default function CollectionFavorite({ctx, item}: {ctx: Context; item: LibraryCollection}) {
  const library = useOptionalService(ctx, 'libraryCollections');
  const saved = useSyncExternalStore(library?.subscribe ?? noEvents, () =>
    library?.has(item.kind, item),
  );
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const colors = useDisplayColors();
  if (!library) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={saved ? '取消回听收藏' : '收藏到回听'}
      accessibilityState={{selected: !!saved, busy, disabled: busy}}
      disabled={busy}
      onPress={async () => {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        try {
          await library.set(item, !saved);
        } catch (error) {
          ctx.rewindUi.reportError(error);
        } finally {
          pending.current = false;
          setBusy(false);
        }
      }}
      style={({pressed}) => [
        styles.button,
        {backgroundColor: colors.bar},
        pressed && {opacity: 0.7},
      ]}
    >
      <Icon
        name={saved ? 'heart' : 'heart-outline'}
        color={saved ? colors.accent : colors.text}
        size={22}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
