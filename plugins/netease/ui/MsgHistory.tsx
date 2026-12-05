import {playTracks} from '../../../src/host/shared/rewind-ui/player/commands';
import {albumRoute} from '../../../src/host/shared/catalog-ui/services/entityRoutes';
import * as React from 'react';
import * as reactNativeSpringScrollview from '../../../src/host/shared/rewind-ui/components/Scrolling';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
import providers from '../../../src/host/shared/catalog-ui/services/providers';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import * as services from '../../../src/host/shared/catalog-ui/services/index';
import * as utils from '../../../src/host/shared/rewind-ui/utils/index';
import queue from '../../../src/host/shared/rewind-ui/player/videoActions';
import MessageBubble from './messages/styles';
import type {ScreenProps} from '../../../src/host/shared/rewind-ui/navigation/types';
import type {TrackFields, TrackId} from '../../../src/host/shared/catalog-ui/services/track';
import type {SearchEntity} from '../../../src/host/shared/catalog-ui/services/searchEntities';
import type {responses} from '../../../src/host/shared/catalog-ui/services/netease/responses';
import type * as z from 'zod/mini';
import {messagePayload} from './messages/payload';
type Message = NonNullable<z.output<typeof responses.msg_history>['msgs']>[number];
class MsgHistory extends React.Component<
  ScreenProps<'MsgHistory'>,
  {title?: string; data: Message[]; loaded: boolean}
> {
  _scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  state: {title?: string; data: Message[]; loaded: boolean} = {
    title: '……',
    data: [],
    loaded: false,
  };
  getMsgUser = async (userId: TrackId) => {
    const response = await services.Netease.msg_history({
      userId,
    });
    if (response?.msgs) {
      this.setState({
        data: response.msgs,
        loaded: true,
      });
    }
  };
  onTop = () => {
    this._scrollView?.scrollToBegin();
  };
  onClosed = () => {
    this.props.navigation.goBack();
  };
  formatRow = function (e: Message) {
    const t = messagePayload.parse(JSON.parse(e.msg));
    return {
      subtitle: t.msg,
      data: t,
      time: utils.timeFormatter.localeString(e.time),
    };
  };
  Album = (e: SearchEntity) => {
    const album = albumRoute(providers.netEase, e);
    if (album) this.props.navigation.navigate('AlbumPage', album);
  };
  _renderItem = ({item, index}: {item: Message; index: number}) => {
    const n = this.formatRow(item);
    return React.createElement(MessageBubble, {
      key: index,
      outgoing:
        String(item.fromUser.userId) !== String(this.props.route.params?.item.fromUser.userId),
      msg: n.subtitle !== '' ? n.subtitle : null,
      data: n.data,
      time: n.time,
      onAlbum: () => {
        return this.Album(n.data.album!);
      },
      onMV: () => {
        return this.MV(n.data.mv!);
      },
      onSong: () => {
        return this.Song(n.data.song!);
      },
    });
  };
  MV = function ({id}: {id?: TrackId}) {
    queue.playMV(id!, providers.netEase);
  };
  Song = function (e: TrackFields) {
    playTracks({song: e, tracks: [e], index: 0, api: providers.netEase, type: 'insert'});
  };
  componentDidMount() {
    const params = this.props.route.params;
    if (params) {
      const t = params.item;
      if (t) {
        if (t.fromUser) {
          this.setState({
            title: t.fromUser.nickname,
          });
        }
        this.getMsgUser(t.fromUser.userId);
      }
    }
  }
  render() {
    const data = this.state.data;
    return (
      <components.PageContainer
        largeTitle
        goBack={this.onClosed}
        title={this.state.title}
        onTop={this.onTop}
        backIcon={{
          name: icons.WINDOW_CLOSE,
        }}
      >
        {!this.state.loaded && <components.Spinkit />}
        <reactNativeSpringScrollview.SpringScrollView
          contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 16, gap: 12}}
          ref={(t) => {
            this._scrollView = t;
          }}
          showsVerticalScrollIndicator={false}
        >
          {data.map((t, index) =>
            this._renderItem({
              item: t,
              index,
            }),
          )}
        </reactNativeSpringScrollview.SpringScrollView>
      </components.PageContainer>
    );
  }
}
export default MsgHistory;
