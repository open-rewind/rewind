// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState} from 'react';
import type {PluginViewProps} from '@openrewind/core';
import DrawerRow from '../../../src/host/shared/catalog-ui/DrawerRow';
import {emitter} from '../../../src/host/shared/rewind-ui/events';
import names from '../../../src/host/shared/rewind-ui/events/names';
import locales from '../../../src/host/shared/rewind-ui/locales';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';

export default function DrawerLinks({ctx, params}: PluginViewProps) {
  const {onClose} = params as {onClose(): void};
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => {
    let request: AbortController | undefined;
    const refresh = async () => {
      request?.abort();
      const current = (request = new AbortController());
      const catalog = ctx.sources.get(ctx.pluginId)?.catalog;
      if (catalog?.kind !== 'netease') return;
      try {
        const result = await catalog.api.withSignal(current.signal).login_status();
        if (current.signal.aborted) return;
        if (result.code !== 200 && result.code !== 301)
          throw new Error(result.message || '网易云账号状态检查失败（' + result.code + '）');
        setLoggedIn(result.code === 200 && result.profile != null);
      } catch (error) {
        if (!current.signal.aborted) toast(errorMessage(error));
      }
    };
    void refresh();
    const remove = emitter.addListener(names.UserLogined, refresh).remove;
    return () => {
      remove();
      request?.abort();
    };
  }, [ctx]);
  if (!loggedIn) return null;
  const open = (page: string) => {
    ctx.ui.navigate(page);
    onClose();
  };
  return (
    <>
      <DrawerRow title={locales.INBOX} icon={icons.EMAIL_OUTLINE} onPress={() => open('Msg')} />
      <DrawerRow
        title={locales.CLOUD_DRIVE}
        icon={icons.CLOUD_OUTLINE}
        onPress={() => open('Cloud')}
      />
    </>
  );
}
