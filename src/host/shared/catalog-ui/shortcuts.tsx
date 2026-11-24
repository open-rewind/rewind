// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {Context} from '@openrewind/core';
import ShortcutButton from './ShortcutButton';

export function registerShortcut(
  ctx: Context,
  shortcut: {id: string; title: string; icon: {name: string; color?: string}; order: number},
  onPress: () => void,
) {
  const {id, title, icon, order} = shortcut;
  return ctx.ui.registerSlot('rewind.shortcuts', {
    id,
    title,
    order,
    component: () => <ShortcutButton title={title} icon={icon} onPress={onPress} />,
  });
}
