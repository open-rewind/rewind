import {themedStyles} from '../../../src/host/shared/rewind-ui/theme/useDisplayColors';
import {DisplayThemeContext} from '@openrewind/core';
import {playTracks} from '../../../src/host/shared/rewind-ui/player/commands';
import MediaRow from '../../../src/host/shared/rewind-ui/components/MediaRow';
import Text from '../../../src/host/shared/rewind-ui/components/Text';
import CollectionHeader from '../../../src/host/shared/catalog-ui/CollectionHeader';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from '../../../src/host/shared/rewind-ui/components/Scrolling';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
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
  error?: string;
  hasMore: boolean;
}
const pageSize = 30;
class RadioDetail extends React.PureComponent<
  Pick<ScreenProps<'RadioDetail'>, 'route'> & {
    navigation: Pick<ScreenProps<'RadioDetail'>['navigation'], 'goBack'>;
  },
  State
> {
  static contextType = DisplayThemeContext;

  requestId = 0;
  pending = false;
  _scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  state: State = {
    loaded: false,
    data: [],
    page: 0,
    asc: false,
    hasMore: false,
  };
  onTop = () => {
    this._scrollView?.scrollToBegin();
  };
  getData = async (id: TrackId, asc = false) => {
    const request = ++this.requestId;
    this.pending = false;
    this.setState({id, asc, page: 0, data: [], loaded: false, error: undefined, hasMore: false});
    try {
      const result = await services.Netease.radio_detail({id, asc, limit: pageSize});
      if (request !== this.requestId) return;
      if (result.code !== 200 || !result.programs)
        throw new Error(result.message || '电台节目读取失败');
      this.setState({
        data: result.programs,
        loaded: true,
        hasMore: result.more ?? result.programs.length === pageSize,
      });
    } catch (error) {
      if (request === this.requestId) {
        this.setState({loaded: true, error: errorMessage(error)});
      }
    }
  };
  getMore = async () => {
    if (this.pending || this.state.id == null || !this.state.hasMore) return;
    const request = this.requestId;
    const {id, asc} = this.state;
    const page = this.state.page + 1;
    this.pending = true;
    try {
      const result = await services.Netease.radio_detail({
        id,
        asc,
        limit: pageSize,
        offset: pageSize * page,
      });
      if (request !== this.requestId) return;
      const programs = result.programs;
      if (result.code !== 200 || !programs) throw new Error(result.message || '电台节目读取失败');
      const hasMore = programs.length > 0 && (result.more ?? programs.length === pageSize);
      this.setState((state) => ({data: [...state.data, ...programs], page, hasMore}));
      this._scrollView?.endLoading(!hasMore);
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
    const {asc, id} = this.state;
    if (id == null) return;
    void this.getData(id, !asc);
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
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const m = resolveMStyles(themeColors);

    const state = this.state;
    const {loaded, data, asc, error, hasMore} = state;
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
          key={String(asc)}
          ref={(t) => {
            this._scrollView = t;
          }}
          onLoading={hasMore ? this.getMore : undefined}
        >
          <CollectionHeader
            artwork={neteaseArtwork(radio?.picUrl, 500)}
            title={radio?.name}
            subtitle={radio?.category}
          />
          {loaded ? (
            <ReactNative.View style={m.programs}>
              {data.map((item, index) => this._renderItem({item, index}))}
              {data.length === 0 && (
                <ReactNative.View style={m.status}>
                  <Text selectable={!!error} style={m.caption}>
                    {error ?? '暂无电台节目'}
                  </Text>
                  {error && radio && (
                    <components.TextButton
                      text={locales.RETRY_ACCOUNT}
                      onPress={() => this.getData(radio.id, asc)}
                    />
                  )}
                </ReactNative.View>
              )}
            </ReactNative.View>
          ) : (
            <components.Spinkit />
          )}
        </reactNativeSpringScrollview.SpringScrollView>
      </components.PageContainer>
    );
  }
}
const resolveMStyles = themedStyles((themeColors) =>
  ReactNative.StyleSheet.create({
    programs: {paddingHorizontal: 20, paddingBottom: 16},
    status: {alignItems: 'center', gap: 12},
    caption: {color: themeColors.secondaryText, textAlign: 'center'},
  }),
);
export default RadioDetail;
