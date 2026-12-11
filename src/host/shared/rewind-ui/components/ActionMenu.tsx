// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {
  Alert,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import locales from '../locales';
import {radius, space, type} from '../theme/tokens';
import {useDisplayColors} from '../theme/useDisplayColors';
import Icon from './Icon';
import {FloatingSheet} from '@openrewind/core/ui';

interface Action {
  id?: string;
  title: string;
  icon: string;
  leading?: ReactNode;
  run(): void;
  disabled?: boolean;
  confirmation?: string;
  selected?: boolean;
}

export default function ActionMenu({
  label,
  children,
  actions,
  disabled = false,
  selected,
  triggerStyle,
}: {
  label: string;
  children: ReactNode;
  actions: readonly Action[];
  disabled?: boolean;
  selected?: boolean;
  triggerStyle?: StyleProp<ViewStyle>;
}) {
  const colors = useDisplayColors();
  const keyboardListener = useRef<ReturnType<typeof Keyboard.addListener> | null>(null);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  useEffect(() => () => keyboardListener.current?.remove(), []);

  function show() {
    if (keyboardListener.current) return;
    if (!Keyboard.isVisible()) {
      setOpen(true);
      return;
    }
    keyboardListener.current = Keyboard.addListener('keyboardDidHide', () => {
      keyboardListener.current?.remove();
      keyboardListener.current = null;
      setOpen(true);
    });
    Keyboard.dismiss();
  }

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
        accessibilityState={{disabled, expanded: open, selected}}
        disabled={disabled}
        onPress={show}
        style={({pressed}) => [
          styles.trigger,
          triggerStyle,
          (disabled || pressed) && styles.pressed,
        ]}
      >
        {children}
      </Pressable>
      <FloatingSheet open={open} close={close}>
        <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
          {actions.map((action) => {
            const color = action.confirmation ? colors.danger : colors.text;
            return (
              <Pressable
                key={action.id ?? action.title}
                accessibilityRole="button"
                accessibilityLabel={action.title}
                accessibilityState={{disabled: action.disabled, selected: action.selected}}
                disabled={action.disabled}
                onPress={() => select(action)}
                style={({pressed}) => [
                  styles.row,
                  pressed && {backgroundColor: colors.bar},
                  action.disabled && styles.disabled,
                ]}
              >
                {action.leading ?? <Icon name={action.icon} size={22} color={color} />}
                <Text style={[styles.title, {color}]}>{action.title}</Text>
                {action.selected && <Icon name="check" size={20} color={colors.accent} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </FloatingSheet>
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
  disabled: {opacity: 0.45},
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
