import {playTracks} from '../../../src/host/shared/rewind-ui/player/commands';
import MediaRow from '../../../src/host/shared/rewind-ui/components/MediaRow';
import CollectionHeader from '../../../src/host/shared/catalog-ui/CollectionHeader';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from '../../../src/host/shared/rewind-ui/components/Scrolling';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
import ParallaxList from '../../../src/host/shared/rewind-ui/components/ParallaxList';
import providers from '../../../src/host/shared/catalog-ui/services/providers';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import locales from '../../../src/host/shared/rewind-ui/locales';
import * as services from '../../../src/host/shared/catalog-ui/services/index';
import type {ScreenProps} from '../../../src/host/shared/rewind-ui/navigation/types';
import type {TrackId} from '../../../src/host/shared/catalog-ui/services/track';
import type * as z from 'zod/mini';
import type {program} from '../../../src/host/shared/catalog-ui/services/schemas';
import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
type Program = z.output<typeof program>;
interface State {
  loaded: boolean;
  data: Program[];
  page: number;
  asc: boolean;
  id?: TrackId;
}
class RadioDetail extends React.PureComponent<
  Pick<ScreenProps<'RadioDetail'>, 'route'> & {
    navigation: Pick<ScreenProps<'RadioDetail'>['navigation'], 'goBack'>;
  },
  State
> {
  requestId = 0;
  pending = false;
  _scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  state: State = {
    loaded: false,
    data: [],
    page: 0,
    asc: false,
  };
  onTop = () => {
    this._scrollView?.scrollToBegin();
  };
  getData = async (id: TrackId, asc = false) => {
    const request = ++this.requestId;
    this.pending = false;
    this.setState({id, asc, page: 0, data: [], loaded: false});
    try {
      const e = await services.Netease.radio_detail({
        id,
        asc,
      });
      if (request !== this.requestId) return;
      const e_programs = e.programs;
      if (e.code !== 200 || !e_programs) throw new Error(e.message || '电台节目读取失败');
      if (e.code === 200 && e_programs) {
        this.setState({
          data: e_programs,
          loaded: true,
        });
      }
    } catch (error) {
      if (request === this.requestId) {
        this.setState({loaded: true});
        toast(errorMessage(error));
      }
    }
  };
  getMore = async () => {
    if (this.pending || this.state.id == null) return;
    const request = this.requestId;
    const {id, asc} = this.state;
    const page = this.state.page + 1;
    this.pending = true;
    try {
      const result = await services.Netease.radio_detail({id, asc, offset: 30 * page});
      if (request !== this.requestId) return;
      const programs = result.programs;
      if (result.code !== 200 || !programs) throw new Error(result.message || '电台节目读取失败');
      this.setState((state) => ({data: [...state.data, ...programs], page, loaded: true}));
      this._scrollView?.endLoading(programs.length === 0);
    } catch (error) {
      if (request === this.requestId) {
        this._scrollView?.endLoading();
        toast(errorMessage(error));
      }
    } finally {
      if (request === this.requestId) this.pending = false;
    }
  };
  onChangeOrder = () => {
    const state = this.state;
    const {asc, id} = state;
    this.getData(id!, !asc);
    this.setState({
      asc: !asc,
      loaded: false,
    });
    this.onTop();
  };
  _renderItem = ({item, index}: {item: Program; index: number}) => {
    return (
      <MediaRow
        key={item.id ?? index}
        artwork={neteaseArtwork(item.coverUrl, 200)}
        title={item.name ?? ''}
        subtitle={item.description}
        onPress={() => {
          return this.playRadio(item, index);
        }}
      />
    );
  };
  playRadio = (song: Program, t: number) => {
    const data = this.state.data;
    playTracks({song, tracks: data, index: t, api: providers.netEase});
  };
  componentDidMount() {
    const params = this.props.route.params;
    if (params) {
      const t = params.item;
      if (t) {
        this.getData(t.id);
      }
    }
  }
  componentWillUnmount() {
    this.requestId++;
  }
  render() {
    const state = this.state;
    const {loaded, data, asc} = state;
    const radio = this.props.route.params?.item;
    return (
      <components.PageContainer
        title={locales.RADIOS}
        goBack={this.props.navigation.goBack}
        onTop={this.onTop}
        rightIcon={{
          name: asc ? icons.ARROW_UP : icons.ARROW_DOWN,
          accessibilityLabel: asc ? '按发布时间从新到旧' : '按发布时间从旧到新',
          onPress: this.onChangeOrder,
        }}
      >
        <reactNativeSpringScrollview.SpringScrollView
          ref={(t) => {
            this._scrollView = t;
          }}
          onLoading={this.getMore}
          loadingFooter={ParallaxList}
        >
          <CollectionHeader
            artwork={neteaseArtwork(radio?.picUrl, 500)}
            title={radio?.name}
            subtitle={radio?.category}
          />
          {loaded ? (
            <ReactNative.View style={m.programs}>
              {data.map((item, index) => this._renderItem({item, index}))}
            </ReactNative.View>
          ) : (
            <components.Spinkit />
          )}
        </reactNativeSpringScrollview.SpringScrollView>
      </components.PageContainer>
    );
  }
}
const m = ReactNative.StyleSheet.create({
  programs: {paddingHorizontal: 20, paddingBottom: 16},
});
export default RadioDetail;
