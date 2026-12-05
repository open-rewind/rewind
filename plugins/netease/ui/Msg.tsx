import {toast} from '../../../src/host/shared/rewind-ui/native/toast';
import * as React from 'react';
import * as reactNativeSpringScrollview from '../../../src/host/shared/rewind-ui/components/Scrolling';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
import MediaRow from '../../../src/host/shared/rewind-ui/components/MediaRow';
import {neteaseArtwork} from '../../../src/host/shared/catalog-ui/services/netease/artwork';
import locales from '../../../src/host/shared/rewind-ui/locales/index';
import * as services from '../../../src/host/shared/catalog-ui/services/index';
import '../../../src/host/shared/rewind-ui/utils/index';
import type {ScreenProps} from '../../../src/host/shared/rewind-ui/navigation/types';
import type {responses} from '../../../src/host/shared/catalog-ui/services/netease/responses';
import type * as z from 'zod/mini';
import {messagePayload} from './messages/payload';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';
type Message = NonNullable<z.output<typeof responses.msg>['msgs']>[number];
interface State {
  data: Message[];
  loaded: boolean;
  msgModalShow: boolean;
  pickedItem: Message | null;
}
class Msg extends React.PureComponent<ScreenProps<'Msg'>, State> {
  _scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  state: State = {
    data: [],
    loaded: false,
    msgModalShow: false,
    pickedItem: null,
  };
  getMsg = async () => {
    try {
      const response = await services.Netease.msg();
      if (response?.code === 301) {
        toast(locales.NETEASE_NOT_LOGIN);
        this.props.navigation.navigate('NeteaseLogin');
        return;
      }
      if (response?.msgs) {
        this.setState({
          data: response.msgs,
        });
      }
    } catch (error) {
      toast(errorMessage(error));
    } finally {
      this.setState({
        loaded: true,
      });
    }
  };
  onTop = () => {
    this._scrollView?.scrollToBegin();
  };
  formatRow = function (e: Message) {
    const msg = messagePayload.parse(JSON.parse(e.lastMsg)).msg;
    return {
      img: neteaseArtwork(e.fromUser.avatarUrl, 200),
      title: e.fromUser.nickname,
      subtitle: msg,
    };
  };
  onUserInfo = (e: Message) => {
    const userId = e.fromUser.userId;
    if (typeof userId === 'number') {
      this.props.navigation.navigate('UserPage', {
        sourceId: 'org.openrewind.netease',
        id: String(userId),
        title: e.fromUser.nickname,
        artwork: e.fromUser.avatarUrl,
      });
    }
  };
  renderItem = ({item, index}: {item: Message; index: number}) => {
    const a = this.formatRow(item);
    return (
      <MediaRow
        key={index}
        artwork={a.img}
        round
        title={a.title ?? ''}
        subtitle={a.subtitle}
        onPress={() => {
          return this.onMsg(item);
        }}
        artworkLabel={`${a.title ?? ''}的资料`}
        onArtworkPress={() => {
          return this.onUserInfo(item);
        }}
      />
    );
  };
  onMsg = (e: Message) => {
    this.props.navigation.navigate('MsgHistory', {
      item: e,
    });
  };
  componentDidMount() {
    this.getMsg();
  }
  render() {
    const data = this.state.data;
    return (
      <components.PageContainer
        largeTitle
        title={locales.INBOX}
        goBack={() => {
          return this.props.navigation.goBack();
        }}
        onTop={this.onTop}
      >
        {this.state.loaded === false ? (
          <components.Spinkit />
        ) : (
          <reactNativeSpringScrollview.SpringScrollView
            contentContainerStyle={{paddingHorizontal: 20, paddingBottom: 16}}
            ref={(t) => {
              this._scrollView = t;
            }}
            showsVerticalScrollIndicator={false}
          >
            {data.map((t, index) =>
              this.renderItem({
                item: t,
                index,
              }),
            )}
          </reactNativeSpringScrollview.SpringScrollView>
        )}
      </components.PageContainer>
    );
  }
}
export default Msg;
