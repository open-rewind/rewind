// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only

export const radius = {
  art: 8,
  card: 16,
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
  page: 28,
  section: 20,
  body: 16,
  secondary: 13,
} as const;

export const motion = {
  press: 100,
  state: 180,
  panel: 260,
  SNAP: {duration: 400, dampingRatio: 1},
} as const;
