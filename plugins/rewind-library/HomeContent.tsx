import React from 'react';
import {StyleSheet, View} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {PluginView, type ViewEntry} from '@openrewind/core';
import type {CatalogAccount} from '../shared/catalog-ui/accounts';
import {readLegacy} from '../shared/catalog-ui/accounts';
import Pager from '../shared/rewind-ui/components/Pager';
import Background from '../shared/rewind-ui/components/Background';
import FadingEdge from '../shared/rewind-ui/components/FadingEdge';
import {getContext} from '../shared/rewind-ui/runtime';
import {emitter} from '../shared/rewind-ui/events';
import names from '../shared/rewind-ui/events/names';
import {storage} from '../shared/rewind-ui/storage';
import keys from '../shared/rewind-ui/storage/keys';
import {toast} from '../shared/rewind-ui/native/toast';
import log from '../shared/catalog-ui/services/logger';
import {groupedArray, swap} from '../shared/rewind-ui/utils';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import {STATUS_BAR_HEIGHT} from '../shared/rewind-ui/theme/constants';
import {defaultSettings} from '../shared/rewind-ui/settings/defaults';
import type {Navigation} from '../shared/rewind-ui/navigation/types';
import Playlists from './Playlists';

interface State {
  quickPage: number;
  autoSetPlaylistOrder: boolean;
  pagesOrder: string[];
  apisOrder: string[];
}

function ordered<T>(items: readonly T[], order: readonly string[], key: (item: T) => string) {
  const positions = new Map(order.map((id, index) => [id, index]));
  return [...items].sort(
    (a, b) => (positions.get(key(a)) ?? Infinity) - (positions.get(key(b)) ?? Infinity),
  );
}

export default class HomeContent extends React.PureComponent<{navigation: Navigation}, State> {
  state: State = {
    quickPage: 0,
    autoSetPlaylistOrder: defaultSettings.autoSetPlaylistOrder.on,
    pagesOrder: [],
    apisOrder: [],
  };
  private lifetime = new AbortController();
  private stop: (() => unknown)[] = [];
  private requests = new Map<CatalogAccount, AbortController>();
  private opened = new Set<CatalogAccount>();
  private connected = false;

  async loadOrder() {
    try {
      const [pages, apis] = await Promise.all([
        readLegacy<{page: string}[]>(storage, keys.pagesOrder),
        readLegacy<string[]>(storage, keys.apisOrder),
      ]);
      if (!this.lifetime.signal.aborted)
        this.setState({pagesOrder: pages?.map(({page}) => page) ?? [], apisOrder: apis ?? []});
    } catch (error) {
      if (!this.lifetime.signal.aborted) toast('读取排序失败：' + errorMessage(error));
    }
  }

  syncAccounts = () => {
    const accounts = getContext().catalogAccounts.list();
    for (const [account, request] of this.requests) {
      if (accounts.includes(account)) continue;
      request.abort();
      this.requests.delete(account);
    }
    for (const account of this.opened) {
      if (!accounts.includes(account)) this.opened.delete(account);
    }
    for (const account of accounts) {
      if (this.opened.has(account)) continue;
      this.opened.add(account);
      const signal = this.lifetime.signal;
      void account.home?.onOpen?.(account.snapshot(), signal).catch((error) => {
        if (!signal.aborted && this.opened.has(account)) log('账号初始化失败', errorMessage(error));
      });
      if (this.connected) void this.refresh(account);
    }
    this.forceUpdate();
  };

  refresh = async (account: CatalogAccount) => {
    if (!this.connected || !account.home) return;
    this.requests.get(account)?.abort();
    const request = new AbortController();
    this.requests.set(account, request);
    const snapshot = account.snapshot();
    try {
      const update = await account.home.refresh(
        snapshot,
        this.state.autoSetPlaylistOrder,
        request.signal,
      );
      if (request.signal.aborted || !update) return;
      await account.update((current) =>
        request.signal.aborted || current.profile !== snapshot.profile
          ? current
          : {...current, ...update},
      );
      if (!request.signal.aborted) this.forceUpdate();
    } catch (error) {
      if (!request.signal.aborted) toast('歌单加载失败：' + errorMessage(error));
    } finally {
      if (this.requests.get(account) === request) this.requests.delete(account);
    }
  };

  async collectOrder(api: string, index: number) {
    if (!index || !this.state.autoSetPlaylistOrder) return;
    const account = getContext()
      .catalogAccounts.list()
      .find(({key}) => key === api);
    if (!account) return;
    try {
      await account.update((current) => {
        if (!current.playlists?.[index]) return {...current};
        const playlists = [...current.playlists];
        swap(playlists, index, 1);
        return {...current, playlists};
      });
      if (!this.lifetime.signal.aborted) this.forceUpdate();
    } catch (error) {
      if (!this.lifetime.signal.aborted) toast('保存歌单顺序失败：' + errorMessage(error));
    }
  }

  componentDidMount() {
    const ctx = getContext();
    this.stop.push(
      ctx.ui.subscribe(() => this.forceUpdate()),
      ctx.catalogAccounts.subscribe(this.syncAccounts),
      ctx.on('internal/service', (name) => {
        if (name === 'playlists') this.forceUpdate();
      }),
      emitter.addListener(names.UserLogined, () => {
        this.forceUpdate();
        for (const account of ctx.catalogAccounts.list()) void this.refresh(account);
      }).remove,
      emitter.addListener(names.PlaylistUserChanged, (key) => {
        const account = ctx.catalogAccounts.list().find((item) => item.key === key);
        if (account) this.requests.get(account)?.abort();
        this.forceUpdate();
      }).remove,
      emitter.addListener(names.PlaylistSetOrder, ({api, index}) => {
        void this.collectOrder(api, index);
      }).remove,
      emitter.addListener(names.SetHomeState, (state) => this.setState(state)).remove,
    );
    this.syncAccounts();
    void this.loadOrder();
    void NetInfo.fetch()
      .then(({isConnected}) => {
        if (this.lifetime.signal.aborted) return;
        this.connected = isConnected === true;
        if (this.connected) {
          for (const account of ctx.catalogAccounts.list()) void this.refresh(account);
        }
      })
      .catch((error) => {
        if (!this.lifetime.signal.aborted) log('网络状态读取失败', errorMessage(error));
      });
  }

  componentWillUnmount() {
    this.lifetime.abort();
    for (const request of this.requests.values()) request.abort();
    for (const release of this.stop) release();
  }

  renderShortcuts(entries: readonly ViewEntry[]) {
    if (!entries.length) return null;
    const items = ordered(
      [...entries].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      this.state.pagesOrder,
      ({id}) => id,
    );
    const pages = groupedArray(items, 4);
    return (
      <View style={{marginBottom: 8}}>
        <Pager
          key={items.map(({id}) => id).join(',')}
          initialPage={0}
          style={{height: 68, width: '100%'}}
          onPageSelected={(event) => this.setState({quickPage: event.nativeEvent.position})}
        >
          {pages.map((page, index) => (
            <View style={styles.shortcuts} key={index}>
              {page.map((entry) => (
                <PluginView key={entry.id} entry={entry} />
              ))}
            </View>
          ))}
        </Pager>
        {pages.length > 1 && (
          <View
            accessible
            accessibilityLabel={`快捷功能，第 ${Math.min(this.state.quickPage + 1, pages.length)} 页，共 ${pages.length} 页`}
            style={styles.indicators}
          >
            {pages.map((_, index) => {
              const selected = Math.min(this.state.quickPage, pages.length - 1) === index;
              return (
                <View
                  key={index}
                  style={{
                    height: 3,
                    width: selected ? 12 : 3,
                    borderRadius: 2,
                    backgroundColor: selected ? '#bdbdbd' : '#454545',
                  }}
                />
              );
            })}
          </View>
        )}
      </View>
    );
  }

  render() {
    const ctx = getContext();
    const accounts = ctx.catalogAccounts.list();
    const tabs = accounts
      .filter(({home}) => home !== undefined)
      .sort((a, b) => (a.home?.order ?? 0) - (b.home?.order ?? 0))
      .map(({key}) => key);
    const apisOrder = ordered(
      ctx.get('playlists') ? ['custom', ...tabs] : tabs,
      this.state.apisOrder,
      (key) => key,
    );
    return (
      <View style={styles.container}>
        <Background />
        {this.renderShortcuts(ctx.ui.entries('rewind.shortcuts'))}
        <FadingEdge top={0}>
          <Playlists
            apisOrder={apisOrder}
            accounts={accounts}
            navigation={this.props.navigation}
            onRefresh={this.refresh}
          />
        </FadingEdge>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {flex: 1, paddingTop: STATUS_BAR_HEIGHT + 42},
  shortcuts: {
    height: 68,
    paddingVertical: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  indicators: {
    height: 12,
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
