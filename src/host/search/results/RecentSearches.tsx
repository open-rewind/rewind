// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {storage} from '../../shared/rewind-ui/storage';
import keys from '../../shared/rewind-ui/storage/keys';
import type {SearchHistoryEntry} from '../../shared/rewind-ui/storage/models';
import {useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';
import {errorMessage} from '../../shared/rewind-ui/utils/types';

export default function RecentSearches({
  version,
  submit,
}: {
  version: number;
  submit(text: string): void;
}) {
  const colors = useDisplayColors();
  const [entries, setEntries] = useState<readonly SearchHistoryEntry[]>([]);
  const [failure, setFailure] = useState<string>();
  useEffect(() => {
    let active = true;
    void storage.load<readonly SearchHistoryEntry[]>({key: keys.searchHistory}).then(
      (items) => {
        if (active) setEntries(items.slice(0, 8));
      },
      (error) => {
        if (active && !(error instanceof Error && error.name === 'NotFoundError'))
          setFailure(errorMessage(error));
      },
    );
    return () => {
      active = false;
    };
  }, [version]);
  if (!entries.length && !failure) return null;
  return (
    <View style={styles.block}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[styles.title, {color: colors.text}]}>
          最近搜索
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setFailure(undefined);
            void storage.save({key: keys.searchHistory, data: []}).then(
              () => setEntries([]),
              (error) => setFailure(errorMessage(error)),
            );
          }}
          style={styles.clear}
        >
          <Text style={{color: colors.accent}}>清除</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        {entries.map(({text}) => (
          <Pressable
            key={text}
            accessibilityRole="button"
            style={[styles.chip, {backgroundColor: colors.bar}]}
            onPress={() => submit(text)}
          >
            <Text numberOfLines={1} style={{color: colors.text}}>
              {text}
            </Text>
          </Pressable>
        ))}
      </View>
      {!!failure && (
        <Text accessibilityRole="alert" style={{color: colors.danger}}>
          {failure}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {marginBottom: 18},
  heading: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  title: {fontSize: 20, fontWeight: '700'},
  clear: {minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end'},
  row: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  chip: {
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: 999,
    justifyContent: 'center',
    maxWidth: '100%',
  },
});
