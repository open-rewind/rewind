// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useSyncExternalStore} from 'react';
import {PluginView, type Context} from '@openrewind/core';
import {navigationRef} from '../../../shared/rewind-ui/utils/universalNavigator';
import Home from '../screens/Home';
import {getContext} from '../../../shared/rewind-ui/runtime';
import type {AppRoutes, ScreenProps} from '../../../shared/rewind-ui/navigation/types';
import PageContainer from '../../../shared/rewind-ui/components/PageContainer';

export const homePageId = 'rewind.home';

export function HomePage() {
  return <Home />;
}

export function PluginPage({route, navigation}: ScreenProps<'PluginPage'>) {
  const ctx = getContext();
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const instance = ctx.ui.stack().find(({key}) => key === route.params.instance);
  if (!instance) return null;
  const page = <PluginView entry={instance.page} params={instance.params} />;
  return instance.page.fullScreen ? (
    page
  ) : (
    <PageContainer title={instance.page.title} goBack={() => navigation.goBack()}>
      {page}
    </PageContainer>
  );
}

export function synchronizePluginStack(ctx: Context) {
  if (!navigationRef.isReady()) return;
  const stack = ctx.ui.stack();
  const home = stack.find(({page}) => page.id === homePageId);
  if (!home) return;
  const state = navigationRef.getRootState();
  if (!state) return;
  const routes = state.routes;
  const keys = [
    home.key,
    ...routes.flatMap((route) => {
      if (route.name !== 'PluginPage') return [];
      const params = route.params as AppRoutes['PluginPage'];
      return [params.instance];
    }),
  ];
  ctx.ui.syncStack(keys);
}

export function usePluginNavigation(ctx: Context, ready: boolean) {
  const revision = useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  useEffect(() => {
    if (!ready || !navigationRef.isReady()) return;
    const stack = ctx.ui.stack();
    const keys = new Set(stack.map(({key}) => key));
    const state = navigationRef.getRootState();
    if (!state) return;
    const routes = state.routes.filter(
      (route) =>
        route.name !== 'PluginPage' || keys.has((route.params as AppRoutes['PluginPage']).instance),
    );
    const desired = stack.at(-1);
    if (
      desired &&
      desired.page.id !== homePageId &&
      !routes.some(
        (route) =>
          route.name === 'PluginPage' &&
          (route.params as AppRoutes['PluginPage']).instance === desired.key,
      )
    ) {
      routes.push({key: desired.key, name: 'PluginPage', params: {instance: desired.key}});
    }
    if (
      routes.length !== state.routes.length ||
      routes.some((route, index) => route !== state.routes[index])
    ) {
      navigationRef.resetRoot({...state, routes, index: routes.length - 1});
    }
  }, [ctx, ready, revision]);
}
