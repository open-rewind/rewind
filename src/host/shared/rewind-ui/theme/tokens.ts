// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only

export const radius = {
  art: 8,
  shelf: 12,
  card: 16,
  mini: 18,
  sheet: 26,
  pill: 999,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  page: 20,
  xl: 24,
  xxl: 32,
} as const;

export const type = {
  page: 32,
  section: 20,
  body: 16,
  secondary: 13,
} as const;

export const motion = {
  press: 100,
  state: 150,
  panel: 260,
  SNAP: {stiffness: 340, damping: 36, overshootClamping: true},
  POP: {stiffness: 420, damping: 28},
} as const;

export const dockInset = 14;
