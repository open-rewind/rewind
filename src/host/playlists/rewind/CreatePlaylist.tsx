// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useContext, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {palette} from '../../shared/rewind-ui/theme/constants';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import {errorMessage, hasErrorCode} from '../../shared/rewind-ui/utils/types';
import {sourceIds} from '../../shared/catalog-ui/services/sourceIds';
import type {PlaylistDestination} from '../destinations';

interface Props {
  destinations: readonly Pick<PlaylistDestination, 'id' | 'name'>[];
  initialSource?: string;
  closeModal(): void;
  createPL(sourceId: string, title: string, artwork?: string): Promise<void>;
}

export default function CreatePlaylist({destinations, initialSource, closeModal, createPL}: Props) {
  const reducedMotion = useContext(ReducedMotionContext);
  const [selected, select] = useState(
    () => destinations.find(({id}) => id === initialSource)?.id ?? destinations[0]?.id,
  );
  const [title, setTitle] = useState('');
  const [image, setImage] = useState<string>();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const destination = destinations.find(({id}) => id === selected);
  const device = destination?.id === sourceIds.local;
  const chooseImage = async () => {
    try {
      const {default: picker} = await import('react-native-image-crop-picker');
      const {path} = await picker.openPicker({
        width: 400,
        height: 400,
        cropping: true,
        mediaType: 'photo',
      });
      setImage(path);
    } catch (cause) {
      if (!hasErrorCode(cause, 'E_PICKER_CANCELLED')) setError(errorMessage(cause));
    }
  };
  const submit = async () => {
    if (!destination || !title.trim() || busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      let artwork: string | undefined;
      if (device && image) {
        const {moveToFiles} = await import('../../shared/rewind-ui/storage/files');
        artwork = 'file://' + (await moveToFiles({from: image, dest: 'playlist/imgs'}));
      }
      await createPL(destination.id, title.trim(), artwork);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  return (
    <Modal
      visible
      animationType={reducedMotion ? 'none' : 'slide'}
      onRequestClose={() => {
        if (!busy.current) closeModal();
      }}
    >
      <SafeAreaView style={styles.page}>
        <View style={styles.bar}>
          <Pressable
            accessibilityRole="button"
            disabled={pending}
            onPress={closeModal}
            style={styles.button}
          >
            <Text style={styles.action}>取消</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.heading}>
            新建歌单
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={pending || !destination || !title.trim()}
            onPress={() => void submit()}
            style={styles.button}
          >
            {pending ? (
              <ActivityIndicator />
            ) : (
              <Text style={[styles.action, (!title.trim() || !destination) && styles.muted]}>
                创建
              </Text>
            )}
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {destinations.length > 1 || (!destination && destinations.length > 0) ? (
            <View style={styles.options}>
              {destinations.map(({id, name}) => (
                <Pressable
                  key={id}
                  disabled={pending}
                  accessibilityRole="radio"
                  accessibilityState={{checked: destination?.id === id}}
                  onPress={() => select(id)}
                  style={[styles.option, destination?.id === id && styles.active]}
                >
                  <Text style={destination?.id === id ? styles.selectedText : styles.text}>
                    {name}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={styles.muted}>{destination?.name ?? '暂无可创建歌单的音源'}</Text>
          )}
          <TextInput
            accessibilityLabel="歌单名称"
            placeholder="歌单名称"
            placeholderTextColor={palette.secondaryText}
            editable={!pending}
            value={title}
            onChangeText={setTitle}
            returnKeyType="done"
            onSubmitEditing={() => void submit()}
            style={styles.input}
          />
          {device && (
            <Pressable
              style={styles.cover}
              accessibilityRole="button"
              accessibilityLabel="选择歌单封面"
              onPress={() => void chooseImage()}
              disabled={pending}
            >
              {image ? (
                <Image source={{uri: image}} style={styles.image} />
              ) : (
                <Text style={styles.action}>选择封面</Text>
              )}
            </Pressable>
          )}
          {!!error && (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: {flex: 1, backgroundColor: palette.background},
  bar: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    borderBottomColor: palette.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  heading: {fontSize: 18, fontWeight: '600', color: palette.text},
  button: {minHeight: 48, minWidth: 52, alignItems: 'center', justifyContent: 'center'},
  content: {padding: 20, gap: 18},
  action: {fontSize: 16, color: palette.accent},
  muted: {color: palette.secondaryText},
  options: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  option: {
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: palette.surface,
    justifyContent: 'center',
  },
  active: {backgroundColor: palette.accent},
  text: {color: palette.text},
  selectedText: {color: palette.onAccent, fontWeight: '600'},
  input: {
    minHeight: 52,
    borderBottomColor: palette.border,
    borderBottomWidth: 1,
    color: palette.text,
    fontSize: 22,
  },
  cover: {
    width: 112,
    minHeight: 112,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: palette.surface,
    overflow: 'hidden',
  },
  image: {width: 112, height: 112},
  error: {color: palette.danger},
});
