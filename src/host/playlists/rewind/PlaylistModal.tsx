// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useCallback, useEffect, useRef, type ComponentRef, type PropsWithChildren} from 'react';
import {findNodeHandle, Modal, StyleSheet, useColorScheme, type ModalProps} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {device} from '../../shared/rewind-ui/native/info';
import {useDisplayColors} from '../../shared/rewind-ui/theme/useDisplayColors';

export default function PlaylistModal({
  children,
  animationType,
  onRequestClose,
}: PropsWithChildren<Pick<ModalProps, 'animationType' | 'onRequestClose'>>) {
  const root = useRef<ComponentRef<typeof SafeAreaView>>(null);
  const light = useColorScheme() === 'light';
  const colors = useDisplayColors();
  const updateBars = useCallback(() => {
    const tag = findNodeHandle(root.current);
    if (tag != null) device.setModalAppearance(tag, light);
  }, [light]);
  useEffect(updateBars, [updateBars]);
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={animationType}
      onRequestClose={onRequestClose}
      onShow={updateBars}
    >
      <SafeAreaView ref={root} style={[styles.page, {backgroundColor: colors.page}]}>
        {children}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({page: {flex: 1}});
