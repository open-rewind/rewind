// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useContext, useEffect, useRef, useState} from 'react';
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
import Icon from '../../shared/rewind-ui/components/Icon';
import locales from '../../shared/rewind-ui/locales';
import {palette} from '../../shared/rewind-ui/theme/constants';
import {ReducedMotionContext} from '../../shared/rewind-ui/theme/motion';
import {errorMessage, hasErrorCode} from '../../shared/rewind-ui/utils/types';
import {sourceIds} from '../../shared/catalog-ui/services/sourceIds';
import {type PlaylistDestination, watchPlaylistOwner} from '../destinations';
import {getContext} from '../../shared/rewind-ui/runtime';

interface Props {
  destinations: readonly Pick<PlaylistDestination, 'id' | 'name'>[];
  initialSource?: string;
  closeModal(): void;
  createPL(sourceId: string, title: string, artwork?: string, signal?: AbortSignal): Promise<void>;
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
  const request = useRef<AbortController | null>(null);
  const close = useRef(closeModal);
  close.current = closeModal;
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    request.current = controller;
    const stop = watchPlaylistOwner(getContext(), selected, () => {
      controller.abort();
      close.current();
    });
    return () => {
      stop();
      controller.abort();
    };
  }, [selected]);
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
    const signal = request.current?.signal;
    if (!signal || signal.aborted || !destination || !title.trim() || busy.current) return;
    busy.current = true;
    setPending(true);
    setError('');
    try {
      let artwork: string | undefined;
      if (device && image) {
        const {moveToFiles} = await import('../../shared/rewind-ui/storage/files');
        artwork = 'file://' + (await moveToFiles({from: image, dest: 'playlist/imgs'}));
      }
      signal.throwIfAborted();
      await createPL(destination.id, title.trim(), artwork, signal);
    } catch (cause) {
      if (!signal.aborted) setError(errorMessage(cause));
    } finally {
      busy.current = false;
      if (!signal.aborted) setPending(false);
    }
  };
  return (
    <Modal
      visible
      statusBarTranslucent
      navigationBarTranslucent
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
            <Text style={styles.action}>{locales.CANCEL}</Text>
          </Pressable>
          <Text accessibilityRole="header" style={styles.heading}>
            {locales.NEW_PLAYLIST}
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
                {locales.CREATE_PLAYLIST}
              </Text>
            )}
          </Pressable>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {destinations.length > 1 ? (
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
            <Text style={[styles.source, styles.muted]}>
              {destination?.name ?? locales.NO_WRITABLE_SOURCE}
            </Text>
          )}
          {device && (
            <Pressable
              style={styles.cover}
              accessibilityRole="button"
              accessibilityLabel={locales.SELECT_PLAYLIST_COVER}
              onPress={() => void chooseImage()}
              disabled={pending}
            >
              {image ? (
                <Image source={{uri: image}} style={styles.image} />
              ) : (
                <Icon name="image" size={40} color={palette.accent} />
              )}
            </Pressable>
          )}
          <TextInput
            accessibilityLabel={locales.PLAYLIST_NAME}
            placeholder={locales.PLAYLIST_NAME}
            placeholderTextColor={palette.secondaryText}
            editable={!pending}
            value={title}
            onChangeText={setTitle}
            returnKeyType="done"
            onSubmitEditing={() => void submit()}
            style={styles.input}
          />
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
  content: {alignSelf: 'center', width: '100%', maxWidth: 560, padding: 20, gap: 20},
  action: {fontSize: 16, color: palette.accent},
  muted: {color: palette.secondaryText},
  source: {textAlign: 'center'},
  options: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 4},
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
    borderBottomWidth: StyleSheet.hairlineWidth,
    color: palette.text,
    textAlign: 'center',
    fontWeight: '600',
    fontSize: 24,
  },
  cover: {
    alignSelf: 'center',
    width: '48%',
    maxWidth: 176,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: palette.surface,
    overflow: 'hidden',
  },
  image: {width: '100%', height: '100%'},
  error: {color: palette.danger},
});
