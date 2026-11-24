// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {z} from 'zod';
import {Config as MediaConfig, apply} from '../../src/host/media-engine';

export const manifest = {
  id: 'org.openrewind.midi-engine',
  name: '独立 MIDI 播放后端',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = 'midi-engine';
export const inject = ['backends'];
export const Config = MediaConfig.extend({
  packageName: z.string().min(1).default('io.github.openrewind.midiengine'),
  serviceName: z.string().min(1).default('io.github.openrewind.midiengine.MidiService'),
  resourceKind: z.string().min(1).default('media.midi'),
  name: z.string().min(1).default('MIDI'),
});
export {apply};
