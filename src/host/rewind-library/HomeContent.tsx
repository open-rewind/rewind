import React from 'react';
import {StyleSheet, View} from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import type {CatalogAccount} from '../shared/catalog-ui/accounts';
import {isCatalogAccount, readLegacy} from '../shared/catalog-ui/accounts';
import FadingEdge from '../shared/rewind-ui/components/FadingEdge';
import {getContext} from '../shared/rewind-ui/runtime';
import {emitter} from '../shared/rewind-ui/events';
import names from '../shared/rewind-ui/events/names';
import {storage} from '../shared/rewind-ui/storage';
import keys from '../shared/rewind-ui/storage/keys';
import {toast} from '../shared/rewind-ui/native/toast';
import log from '../shared/catalog-ui/services/logger';
import {swap} from '../shared/rewind-ui/utils';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import {defaultSettings} from '../shared/rewind-ui/settings/defaults';
import type {Navigation} from '../shared/rewind-ui/navigation/types';
import Playlists from './Playlists';

interface State {
  autoSetPlaylistOrder: boolean;
  apisOrder: string[];
  errors: ReadonlyMap<string, string>;
}

function ordered<T>(items: readonly T[], order: readonly string[], key: (item: T) => string) {
  const positions = new Map(order.map((id, index) => [id, index]));
  return [...items].sort(
    (a, b) => (positions.get(key(a)) ?? Infinity) - (positions.get(key(b)) ?? Infinity),
  );
}

export default class HomeContent extends React.PureComponent<
  {
    navigation: Navigation;
    create?: boolean;
    onCreateClose?(): void;
    sourceId?: string;
    sourceFilter?: string;
    header?: React.ReactNode;
    query?: string;
    grid?: boolean;
    sort?: 'added' | 'title' | 'recent';
  },
  State
> {
  state: State = {
    autoSetPlaylistOrder: defaultSettings.autoSetPlaylistOrder.on,
    apisOrder: [],
    errors: new Map(),
  };
  private lifetime = new AbortController();
  private stop: (() => unknown)[] = [];
  private requests = new Map<CatalogAccount, AbortController>();
  private opened = new Set<CatalogAccount>();
  private connected = false;

  setSourceError = (id: string, message?: string) => {
    if (this.lifetime.signal.aborted) return;
    this.setState((state) => {
      if (state.errors.get(id) === message) return null;
      const errors = new Map(state.errors);
      if (message) errors.set(id, message);
      else errors.delete(id);
      return {errors};
    });
  };

  async loadOrder() {
    try {
      const apis = await readLegacy<string[]>(storage, keys.apisOrder);
      if (!this.lifetime.signal.aborted) this.setState({apisOrder: apis ?? []});
    } catch (error) {
      if (!this.lifetime.signal.aborted) toast('读取排序失败：' + errorMessage(error));
    }
  }

  syncAccounts = () => {
    const accounts = getContext().catalogAccounts.list().filter(isCatalogAccount);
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
    this.setSourceError(account.id);
    try {
      const update = await account.home.refresh(
        snapshot,
        this.state.autoSetPlaylistOrder,
        request.signal,
      );
      if (request.signal.aborted || !update) return;
      await account.update((current) =>
        request.signal.aborted || current.loginProfile !== snapshot.loginProfile
          ? current
          : {...current, ...update},
      );
      if (!request.signal.aborted) this.forceUpdate();
    } catch (error) {
      if (!request.signal.aborted && account.snapshot().loginProfile === snapshot.loginProfile)
        this.setSourceError(account.id, errorMessage(error));
    } finally {
      if (this.requests.get(account) === request) this.requests.delete(account);
    }
  };

  async collectOrder(api: string, index: number) {
    if (!index || !this.state.autoSetPlaylistOrder) return;
    const account = getContext()
      .catalogAccounts.list()
      .filter(isCatalogAccount)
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
      emitter.addListener(names.UserLogined, (api) => {
        this.forceUpdate();
        const account = ctx.catalogAccounts
          .list()
          .filter(isCatalogAccount)
          .find((item) => item.key === api);
        if (account) void this.refresh(account);
      }).remove,
      emitter.addListener(names.PlaylistSetOrder, ({api, index}) => {
        void this.collectOrder(api, index);
      }).remove,
      emitter.addListener(names.SetHomeState, (state) => this.setState(state)).remove,
    );
    this.syncAccounts();
    void this.loadOrder();
    this.stop.push(
      NetInfo.addEventListener(({isConnected}) => {
        if (this.lifetime.signal.aborted || this.connected === (isConnected === true)) return;
        this.connected = isConnected === true;
        if (this.connected) {
          for (const account of ctx.catalogAccounts.list().filter(isCatalogAccount))
            void this.refresh(account);
        }
      }),
    );
  }

  componentWillUnmount() {
    this.lifetime.abort();
    for (const request of this.requests.values()) request.abort();
    for (const release of this.stop) release();
  }

  render() {
    const ctx = getContext();
    const accounts = ctx.catalogAccounts.list();
    const tabs = accounts
      .filter(isCatalogAccount)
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
        <FadingEdge top={0}>
          <Playlists
            create={this.props.create}
            onCreateClose={this.props.onCreateClose}
            sourceId={this.props.sourceId}
            sourceFilter={this.props.sourceFilter}
            header={this.props.header}
            query={this.props.query}
            grid={this.props.grid}
            sort={this.props.sort}
            apisOrder={apisOrder}
            accounts={accounts}
            errors={this.state.errors}
            onError={this.setSourceError}
            navigation={this.props.navigation}
            onRefresh={this.refresh}
          />
        </FadingEdge>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {flex: 1},
});
