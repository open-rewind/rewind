// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useState} from 'react';
import {Pressable, StyleSheet, Switch, Text, View} from 'react-native';
import {FloatingSheet} from '@openrewind/core/ui';
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import ActionRow from '../shared/rewind-ui/modals/ActionRow';
import ControlIcon from '../rewind-player/player/ControlIcon';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';
import {useFavorite} from './useFavorite';

interface Props {
  ctx: Context;
  track: Track;
  player?: boolean;
}

export default function FavoriteControl({ctx, track, player}: Props) {
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<string>();
  const favorite = useFavorite(ctx, track, !!player);
  if (!favorite) return null;
  return (
    <>
      {player ? (
        <ControlIcon
          name={favorite.icon}
          color="#fff"
          accessibilityLabel={favorite.title}
          selected={favorite.liked}
          busy={favorite.busy}
          onPress={() =>
            void favorite.run().then((error) => {
              if (!error) return;
              setFailure(error);
              setOpen(true);
            })
          }
          onLongPress={() => setOpen(true)}
          size={23}
        />
      ) : (
        <ActionRow icon="heart-outline" title="收藏位置" onPress={() => setOpen(true)} />
      )}
      {open && (
        <FavoriteLocations
          ctx={ctx}
          track={track}
          dark={player}
          failure={failure}
          onClose={() => {
            setFailure(undefined);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

export function FavoriteLocations({
  ctx,
  track,
  dark,
  failure,
  onClose,
}: Props & {
  dark?: boolean;
  failure?: string;
  onClose(): void;
}) {
  const favorite = useFavorite(ctx, track, true);
  const colors = useDisplayColors(dark);
  const [showFailure, setShowFailure] = useState(true);
  if (!favorite) return null;
  const targets = [
    {id: 'rewind', title: '回听喜爱', checked: favorite.local, disabled: false},
    {
      id: 'source',
      title: favorite.sourceName ?? '原音源喜爱',
      checked: !!favorite.remote,
      disabled: !favorite.writable || favorite.remote === undefined,
    },
  ] as const;
  const error = favorite.failure ?? (showFailure ? failure : undefined);
  return (
    <FloatingSheet open close={onClose} dark={dark}>
      <View style={styles.body}>
        <Text accessibilityRole="header" style={[styles.title, {color: colors.text}]}>
          收藏位置
        </Text>
        {targets.map(({id, title, checked, disabled}) => (
          <View key={id} style={styles.row}>
            <Text style={[styles.label, {color: colors.text}]}>{title}</Text>
            <Switch
              accessibilityLabel={title}
              value={checked}
              disabled={disabled || favorite.busy}
              trackColor={{true: colors.accent, false: colors.border}}
              onValueChange={(value) => {
                setShowFailure(false);
                void favorite.set(id, value);
              }}
            />
          </View>
        ))}
        {!!error && (
          <>
            <Text accessibilityRole="alert" style={{color: colors.danger}}>
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              style={styles.row}
              onPress={() => {
                setShowFailure(false);
                favorite.retry();
              }}
            >
              <Text style={{color: colors.accent}}>重读收藏状态</Text>
            </Pressable>
          </>
        )}
      </View>
    </FloatingSheet>
  );
}

const styles = StyleSheet.create({
  body: {paddingHorizontal: 20, paddingBottom: 12, gap: 4},
  title: {fontSize: 22, fontWeight: '700', paddingBottom: 8},
  row: {flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12},
  label: {flex: 1, fontSize: 16},
});
