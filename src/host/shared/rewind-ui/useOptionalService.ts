// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState} from 'react';
import type {Context} from '@openrewind/core';

export function useOptionalService<K extends string & keyof Context>(ctx: Context, name: K) {
  const [service, setService] = useState(() => ctx.get(name));
  useEffect(() => {
    const update = () => setService(() => ctx.get(name));
    const dispose = ctx.on('internal/service', (key) => {
      if (key === name) update();
    });
    update();
    return () => {
      dispose();
    };
  }, [ctx, name]);
  return service;
}
