// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useRef, useState, type ComponentRef, type ReactNode} from 'react';
import {
  Alert,
  findNodeHandle,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import locales from '../locales';
import {device} from '../native/info';
import {radius, space, type} from '../theme/tokens';
import {useDisplayColors} from '../theme/useDisplayColors';
import Icon from './Icon';

interface Action {
  title: string;
  icon: string;
  run(): void;
  confirmation?: string;
}

export default function ActionMenu({
  label,
  children,
  actions,
  disabled = false,
  triggerStyle,
}: {
  label: string;
  children: ReactNode;
  actions: readonly Action[];
  disabled?: boolean;
  triggerStyle?: StyleProp<ViewStyle>;
}) {
  const colors = useDisplayColors();
  const light = useColorScheme() === 'light';
  const sheet = useRef<ComponentRef<typeof SafeAreaView>>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  function updateBars() {
    const tag = findNodeHandle(sheet.current);
    if (tag != null) device.setModalAppearance(tag, light);
  }
  useEffect(updateBars, [light]);

  function select(action: Action) {
    close();
    if (action.confirmation) {
      Alert.alert(action.confirmation, undefined, [
        {text: locales.CANCEL, style: 'cancel'},
        {text: action.title, style: 'destructive', onPress: action.run},
      ]);
    } else {
      action.run();
    }
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{disabled, expanded: open}}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={({pressed}) => [
          styles.trigger,
          triggerStyle,
          (disabled || pressed) && styles.pressed,
        ]}
      >
        {children}
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={close}
        onShow={updateBars}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <SafeAreaProvider style={styles.overlay}>
          <Pressable
            accessible={false}
            importantForAccessibility="no"
            onPress={close}
            style={styles.backdrop}
          />
          <SafeAreaView
            ref={sheet}
            accessibilityViewIsModal
            edges={['bottom', 'left', 'right']}
            style={[styles.sheet, {backgroundColor: colors.elevated}]}
          >
            <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
              {actions.map((action) => {
                const color = action.confirmation ? colors.danger : colors.text;
                return (
                  <Pressable
                    key={action.title}
                    accessibilityRole="button"
                    accessibilityLabel={action.title}
                    onPress={() => select(action)}
                    style={({pressed}) => [styles.row, pressed && {backgroundColor: colors.bar}]}
                  >
                    <Icon name={action.icon} size={22} color={color} />
                    <Text style={[styles.title, {color}]}>{action.title}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  pressed: {opacity: 0.7},
  overlay: {flex: 1, justifyContent: 'flex-end'},
  backdrop: {...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 0, 0, 0.4)'},
  sheet: {
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    maxHeight: '80%',
    paddingVertical: space.sm,
  },
  row: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingHorizontal: space.page,
    paddingVertical: space.sm,
  },
  title: {flex: 1, fontSize: type.body},
});
