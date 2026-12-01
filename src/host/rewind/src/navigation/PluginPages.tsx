// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Component, useEffect, useSyncExternalStore, type ReactNode} from 'react';
import {Text} from 'react-native';
import {PluginView, type Context} from '@openrewind/core';
import {navigationRef} from '../../../shared/rewind-ui/utils/universalNavigator';
import type {NavigationState} from '@react-navigation/native';
import Home from '../screens/Home';
import {getContext} from '../../../shared/rewind-ui/runtime';
import type {AppRoutes, ScreenProps} from '../../../shared/rewind-ui/navigation/types';
import PageContainer from '../../../shared/rewind-ui/components/PageContainer';

export const homePageId = 'rewind.home';

export function HomePage() {
  return <Home tab="home" />;
}

class PageBoundary extends Component<
  {title: string; goBack(): void; children: ReactNode},
  {error?: string}
> {
  state: {error?: string} = {};

  static getDerivedStateFromError(error: Error) {
    return {error: error.message};
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <PageContainer title={this.props.title} goBack={this.props.goBack}>
        <Text accessibilityRole="alert" selectable style={{color: '#ef9393', padding: 20}}>
          页面加载失败：{this.state.error}
        </Text>
      </PageContainer>
    );
  }
}

export function PluginPage({route, navigation}: ScreenProps<'PluginPage'>) {
  const ctx = getContext();
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const instance = ctx.ui.stack(route.params.tab).find(({key}) => key === route.params.instance);
  if (!instance) return null;
  const page = <PluginView entry={instance.page} params={instance.params} />;
  const view = instance.page.fullScreen ? (
    page
  ) : (
    <PageContainer title={instance.page.title} goBack={() => navigation.goBack()}>
      {page}
    </PageContainer>
  );
  return (
    <PageBoundary key={instance.key} title={instance.page.title} goBack={() => navigation.goBack()}>
      {view}
    </PageBoundary>
  );
}

function instances(routes: readonly {name: string; params?: object}[]) {
  return routes.flatMap((route) =>
    route.name === 'PluginPage' ? [(route.params as AppRoutes['PluginPage']).instance] : [],
  );
}

export function synchronizePluginStack(
  ctx: Context,
  state: NavigationState,
  previous?: NavigationState,
) {
  ctx.ui.selectStack(state.routes[state.index].name);
  for (const tab of state.routes) {
    const before = previous?.routes.find(({key}) => key === tab.key)?.state;
    if (!before || !tab.state || before === tab.state) continue;
    const old = instances(before.routes);
    const next = instances(tab.state.routes);
    const stack = ctx.ui.stack(tab.name);
    if (
      next.length < old.length &&
      old.length === stack.length - 1 &&
      old.every((key, index) => key === stack[index + 1].key)
    )
      ctx.ui.syncStack([stack[0].key, ...next], tab.name);
  }
}

export function usePluginNavigation(ctx: Context, ready: boolean) {
  const revision = useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  useEffect(() => {
    if (!ready || !navigationRef.isReady()) return;
    const state = navigationRef.getRootState();
    if (!state) return;
    const tabs = state.routes.map((tab) => {
      const screen = tab.state;
      if (!screen || screen.stale !== false) return tab;
      const desired = ctx.ui.stack(tab.name).filter(({page}) => page.id !== homePageId);
      const keys = new Set(desired.map(({key}) => key));
      const routes = screen.routes.filter(
        (route) =>
          route.name !== 'PluginPage' ||
          keys.has((route.params as AppRoutes['PluginPage']).instance),
      );
      const present = new Set(instances(routes));
      for (const {key} of desired) {
        if (!present.has(key))
          routes.push({key, name: 'PluginPage', params: {instance: key, tab: tab.name}});
      }
      if (
        routes.length === screen.routes.length &&
        routes.every((route, i) => route === screen.routes[i])
      )
        return tab;
      return {...tab, state: {...screen, index: routes.length - 1, routes}};
    });
    if (tabs.some((tab, i) => tab !== state.routes[i]))
      navigationRef.resetRoot({...state, routes: tabs});
  }, [ctx, ready, revision]);
}
