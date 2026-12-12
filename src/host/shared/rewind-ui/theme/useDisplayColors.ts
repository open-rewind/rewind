// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {createContext, useContext} from 'react';
import {useColorScheme} from 'react-native';
import {displayColors, type DisplayColors} from './artworkColors';

export const SurfaceTheme = createContext<DisplayColors | undefined>(undefined);

export function useDisplayColors(dark?: boolean) {
  const system = useColorScheme();
  const surface = useContext(SurfaceTheme);
  return dark ? displayColors(false) : (surface ?? displayColors(system === 'light'));
}

export function themedStyles<T>(create: (colors: DisplayColors) => T) {
  const light = displayColors(true);
  const lightStyles = create(light);
  const darkStyles = create(displayColors(false));
  return (colors: DisplayColors) => (colors.page === light.page ? lightStyles : darkStyles);
}
