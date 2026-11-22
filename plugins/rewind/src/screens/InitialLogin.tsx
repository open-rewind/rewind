import React from 'react';
import {ScrollView, StyleSheet} from 'react-native';
import AccountRow from '../../../shared/catalog-ui/AccountRow';
import {PageContainer} from '../../../shared/rewind-ui/components';
import {emitter} from '../../../shared/rewind-ui/events';
import names from '../../../shared/rewind-ui/events/names';
import locales from '../../../shared/rewind-ui/locales';
import type {ScreenProps} from '../../../shared/rewind-ui/navigation/types';
import {getContext} from '../../../shared/rewind-ui/runtime';

export default class InitialLogin extends React.Component<ScreenProps<'InitialLogin'>> {
  stops: (() => unknown)[] = [];

  componentDidMount() {
    const {ui} = getContext();
    const refresh = () => this.forceUpdate();
    this.stops = [
      ui.subscribe(refresh),
      emitter.addListener(names.UserLogined, refresh).remove,
      emitter.addListener(names.PlaylistUserChanged, refresh).remove,
    ];
  }

  componentWillUnmount() {
    for (const stop of this.stops) stop();
  }

  render() {
    const ctx = getContext();
    const {ui} = ctx;
    const accounts = ctx.get('catalogAccounts')?.list() ?? [];
    return (
      <PageContainer title={locales.MANAGE_ACCOUNTS} goBack={this.props.navigation.goBack}>
        <ScrollView contentContainerStyle={styles.content}>
          {ui.pages('account').map((page) => {
            const profile = accounts.find(({page: id}) => id === page.id)?.snapshot().profile;
            const user = profile?.nickname || profile?.userId;
            return (
              <AccountRow
                key={page.id}
                title={page.title}
                detail={user ? `${locales.PLAYLIST_USER} · ${user}` : undefined}
                image={page.image ? {uri: page.image} : undefined}
                onPress={() => ui.navigate(page.id)}
              />
            );
          })}
        </ScrollView>
      </PageContainer>
    );
  }
}

const styles = StyleSheet.create({
  content: {padding: 16, gap: 8},
});
