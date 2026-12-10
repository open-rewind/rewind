// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useColorScheme} from 'react-native';
import {displayColors} from './artworkColors';

export function useDisplayColors(dark?: boolean) {
  const system = useColorScheme();
  return displayColors(!dark && system === 'light');
}
