import React from 'react';
import {StyleSheet} from 'react-native';
import {PageContainer, Spinkit} from '../../../src/host/shared/rewind-ui/components';
import MediaRow from '../../../src/host/shared/rewind-ui/components/MediaRow';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
import {SpringScrollView} from '../../../src/host/shared/rewind-ui/components/Scrolling';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import locales from '../../../src/host/shared/rewind-ui/locales';
import {Netease} from '../../../src/host/shared/catalog-ui/services';
import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
import type {Navigation} from '../../../src/host/shared/rewind-ui/navigation/types';
import type * as z from 'zod/mini';
import type {radio} from '../../../src/host/shared/catalog-ui/services/schemas';

type RadioItem = z.output<typeof radio>;
interface State {
  loaded: boolean;
  radios: RadioItem[];
  type: 0 | 1;
  page: number;
}
export default class Radio extends React.PureComponent<{navigation: Navigation}, State> {
  state: State = {loaded: false, radios: [], type: 0, page: 0};
  list: SpringScrollView | null = null;
  requestId = 0;
  pending = false;
  componentDidMount() {
    this.load(0);
  }
  componentWillUnmount() {
    this.requestId++;
  }
  load = async (type: 0 | 1) => {
    const request = ++this.requestId;
    this.pending = false;
    this.setState({type, page: 0, loaded: false, radios: []});
    try {
      const response = await (type === 1 ? Netease.radio_hot() : Netease.radio_sublist());
      if (request !== this.requestId) return;
      if (response.code === 301) {
        toast(locales.NETEASE_NOT_LOGIN);
        this.props.navigation.navigate('NeteaseLogin');
      } else {
        if (response.code !== 200 || !response.djRadios)
          throw new Error(response.message || locales.ERROR);
        this.setState({radios: response.djRadios});
      }
    } catch (error) {
      if (request === this.requestId) toast(errorMessage(error));
    } finally {
      if (request === this.requestId) this.setState({loaded: true});
    }
  };
  getHotRadio = () => this.load(this.state.type === 0 ? 1 : 0);
  getMore = async () => {
    if (this.state.type !== 1 || this.pending) return;
    const request = this.requestId;
    const page = this.state.page + 1;
    this.pending = true;
    try {
      const response = await Netease.radio_hot(page * 30);
      if (request !== this.requestId) return;
      if (response.code !== 200 || !response.djRadios)
        throw new Error(response.message || locales.ERROR);
      const radios = response.djRadios;
      this.setState((state) => ({radios: [...state.radios, ...radios], page}));
      this.list?.endLoading(radios.length === 0);
    } catch (error) {
      if (request === this.requestId) {
        this.list?.endLoading();
        toast(errorMessage(error));
      }
    } finally {
      if (request === this.requestId) this.pending = false;
    }
  };
  render() {
    return (
      <PageContainer
        largeTitle
        title={this.state.type === 0 ? locales.RADIOS : '热门电台'}
        goBack={this.props.navigation.goBack}
        onTop={() => this.list?.scrollToBegin()}
        rightIcon={{
          name: icons.FILTER_VARIANT,
          accessibilityLabel: this.state.type === 0 ? '查看热门电台' : '查看已订阅电台',
          onPress: this.getHotRadio,
        }}
      >
        {!this.state.loaded && <Spinkit style={styles.loading} />}
        <SpringScrollView
          contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 16}}
          key={this.state.type}
          ref={(view) => {
            this.list = view;
          }}
          onLoading={this.getMore}
        >
          {this.state.radios.map((item, index) => (
            <MediaRow
              key={item.id ?? index}
              artwork={neteaseArtwork(item.picUrl, 200)}
              title={item.name ?? ''}
              subtitle={[item.rcmdtext, item.category].filter(Boolean).join(' · ')}
              onPress={() => this.props.navigation.navigate('RadioDetail', {item})}
            />
          ))}
        </SpringScrollView>
      </PageContainer>
    );
  }
}
const styles = StyleSheet.create({
  loading: {position: 'absolute', top: 0, bottom: 0, left: 0, right: 0},
});
