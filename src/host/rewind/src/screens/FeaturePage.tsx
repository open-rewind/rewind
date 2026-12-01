import {useSyncExternalStore} from 'react';
import type {PageEntry} from '@openrewind/core';
import {Group, Row, SettingsList} from '../features/settings/SettingsList';
import {getContext} from '../../../shared/rewind-ui/runtime';
import locales from '../../../shared/rewind-ui/locales';
import type {Navigation} from '../../../shared/rewind-ui/navigation/types';

export default function FeaturePage({navigation}: {navigation: Pick<Navigation, 'goBack'>}) {
  const ctx = getContext();
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const sources = useSyncExternalStore(
    (listener) => {
      const stop = ctx.sources.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => ctx.sources.list(),
  );
  const accounts = useSyncExternalStore(
    (listener) => {
      const stop = ctx.catalogAccounts.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => ctx.catalogAccounts.list(),
  );
  const pages = ctx.ui.pages('source');
  const extensions = ctx.ui.pages('extension');
  const settings = ctx.ui.pages('settings');
  const pageRow = (page: PageEntry) => (
    <Row key={page.id} title={page.title} onPress={() => ctx.ui.navigate(page.id)} />
  );
  return (
    <SettingsList title={locales.SOURCES_AND_PLUGINS} goBack={navigation.goBack}>
      {accounts.length > 0 && (
        <Group title={locales.MANAGE_ACCOUNTS}>
          {accounts.map((account) => (
            <Row
              key={account.id}
              title={sources.find(({id}) => id === account.id)?.name ?? account.id}
              onPress={() => ctx.ui.navigate(account.page)}
            />
          ))}
        </Group>
      )}
      <Group title={locales.SOURCES}>
        {pages.map(pageRow)}
        {sources
          .filter(({id}) => !pages.some(({ctx: owner}) => owner.pluginId === id))
          .map(({id, name}) => (
            <Row key={id} title={name} />
          ))}
        {sources.length === 0 && pages.length === 0 && <Row title={locales.NO_SOURCES} />}
      </Group>
      {extensions.length > 0 && (
        <Group title={locales.COMMUNITY_EXTENSIONS}>{extensions.map(pageRow)}</Group>
      )}
      {settings.length > 0 && <Group>{settings.map(pageRow)}</Group>}
    </SettingsList>
  );
}
