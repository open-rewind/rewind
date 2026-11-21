// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import createEmitter from '../events/Emitter';
const changes = createEmitter<{changed: undefined}>();
export const registryChanged = () => changes.emit('changed');
export const onRegistryChanged = (listener: () => void) => changes.addListener('changed', listener);
