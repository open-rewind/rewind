// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useCallback, useLayoutEffect, useRef, useState} from 'react';
import {NativeModules} from 'react-native';

const native = NativeModules.RewindArtwork as
  | {color(uri: string): Promise<string | null>}
  | undefined;
const colors = new Map<string, Promise<string | null>>();
const maxColors = 48;

function sample(uri: string) {
  const cached = colors.get(uri);
  if (cached) return cached;
  if (!native) return Promise.resolve(null);
  const pending = native.color(uri).catch(() => null);
  colors.set(uri, pending);
  if (colors.size > maxColors) colors.delete(colors.keys().next().value!);
  void pending.then((color) => {
    if (!color && colors.get(uri) === pending) colors.delete(uri);
  });
  return pending;
}

export function useArtworkColor(uri?: string | null) {
  const [current, setCurrent] = useState<{uri: string; color: string | null}>();
  const request = useRef(0);
  useLayoutEffect(
    () => () => {
      request.current++;
    },
    [uri],
  );
  const onArtworkLoad = useCallback(
    (loadedUri: string) => {
      if (loadedUri !== uri) return;
      const id = ++request.current;
      void sample(loadedUri).then((color) => {
        if (id === request.current)
          setCurrent((previous) =>
            previous?.uri === loadedUri && previous.color === color
              ? previous
              : {uri: loadedUri, color},
          );
      });
    },
    [uri],
  );
  return {swatch: current?.uri === uri ? (current?.color ?? undefined) : undefined, onArtworkLoad};
}
