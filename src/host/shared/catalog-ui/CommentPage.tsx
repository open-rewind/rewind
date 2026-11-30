import SongRow from '../rewind-ui/features/tracks/SongRow';
import Text from '../rewind-ui/components/Text';
import {palette} from '../rewind-ui/theme/constants';
import type {ScreenProps} from '../rewind-ui/navigation/types';
import type {Provider} from './services/providers';
import type {TrackFields, TrackId} from './services/track';
import type {CommentItem, CommentReply} from './comments/formatItem';
import {isNeteaseComment} from './comments/formatItem';
import {errorMessage} from '../rewind-ui/utils/types';
import {toast} from '../rewind-ui/native/toast';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from '../rewind-ui/components/Scrolling';
import * as components from '../rewind-ui/components/index';
import ParallaxList from '../rewind-ui/components/ParallaxList';
import providers from './services/providers';
import icons from '../rewind-ui/theme/icons';
import locales from '../rewind-ui/locales/index';
import * as services from './services/index';
import * as utils from '../rewind-ui/utils/index';
import * as trackInfo from './services/trackInfo';
import commentSegmentation from './comments/commentSegmentation';
import CommentCard from './comments/CommentCard';
import * as formatItem from './comments/formatItem';
import CommentAnalysis from './comments/CommentAnalysis';
type SongInfo = ReturnType<typeof trackInfo.extractFullInfo>;
interface State {
  data: CommentItem[];
  loaded: boolean;
  api: Provider;
  hotComments: CommentItem[];
  total: number;
  offset: number;
  text: string;
  posting: boolean;
  showWordscloud: boolean;
  wordscloud: string[];
  loadWordsCloudDone: boolean;
  noHotComments: boolean;
  isRadio: boolean;
  song?: SongInfo;
  id?: TrackId;
}
class CommentPage extends React.PureComponent<
  Pick<ScreenProps<'CommentPage'>, 'route'> & {
    navigation: Pick<ScreenProps<'CommentPage'>['navigation'], 'navigate' | 'goBack'>;
  },
  State
> {
  _scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  keywordRequest = 0;
  keywordsPending = false;
  posting = false;
  mounted = false;
  init = () => {
    const params = this.props.route.params;
    if (params) {
      const {api, song} = params;
      if (api) {
        this.setState({
          api,
          song: trackInfo.extractFullInfo(song),
        });
        void this.getComment(song, api);
      }
    }
  };
  getComment = (e: TrackFields, t: Provider) => {
    switch (t) {
      case providers.netEase: {
        const id = e.rid || e.id;
        const isRadio = !!e.rid;
        return this.NeteaseComment({
          id: id!,
          isRadio,
        });
      }
      case providers.qqMusic: {
        const id = [e.songid, e.id].find(
          (value) => value != null && /^[1-9]\d*$/.test(String(value)),
        );
        if (id != null) return this.QQMusicCommnet(id);
        this.setState({loaded: true});
        toast('歌曲缺少 QQ 音乐评论标识');
      }
    }
  };
  QQMusicCommnet = async (e: TrackId) => {
    try {
      const response = await services.QQMusic.song_comments({
        songid: e,
      });
      if (!response?.comment) throw new Error('QQ 音乐评论响应缺少列表');
      const {comment, hot_comment} = response;
      const {commentlist, commenttotal} = comment;
      let hotComments: CommentItem[] = [];
      if (hot_comment && hot_comment.commenttotal > 0) {
        hotComments = hot_comment.commentlist;
      }
      this.setState({
        data: commentlist,
        loaded: true,
        total: commenttotal,
        hotComments,
        id: e,
      });
    } catch (error) {
      this.setState({loaded: true});
      toast(errorMessage(error));
    }
  };
  NeteaseComment = async ({
    id,
    offset = 0,
    isRadio = false,
  }: {
    id: TrackId;
    offset?: number;
    isRadio?: boolean;
  }) => {
    try {
      const response = await (isRadio
        ? services.Netease.comment_radio({
            id,
            offset,
          })
        : services.Netease.comment({
            id,
            offset,
          }));
      if (!Array.isArray(response?.comments) || response.total == null) {
        throw new Error(response?.message || locales.ERROR);
      }
      const {comments, hotComments, total} = response;
      this.setState({
        data: comments,
        loaded: true,
        total,
        hotComments: isRadio ? [] : hotComments?.length ? hotComments : comments.slice(0, 15),
        id,
        isRadio,
      });
    } catch (error) {
      this.setState({
        loaded: true,
      });
      toast(errorMessage(error));
    }
  };
  getCommentKeywords = (e: CommentItem[]) => {
    return this.getKeyWords(
      e.flatMap((comment) => {
        const text = isNeteaseComment(comment) ? comment.content : comment.rootcommentcontent;
        return text ? [utils.emojiStrip(text)] : [];
      }),
    );
  };
  getKeyWords = async (texts: string[]) => {
    if (this.keywordsPending) return;
    this.keywordsPending = true;
    const request = ++this.keywordRequest;
    try {
      const words = texts.length ? await commentSegmentation.nlp(texts) : [];
      if (request === this.keywordRequest) this.setState({wordscloud: words});
    } catch (error) {
      if (request === this.keywordRequest) toast(errorMessage(error));
    } finally {
      if (request === this.keywordRequest) {
        this.keywordsPending = false;
        this.setState({loadWordsCloudDone: true});
      }
    }
  };
  renderTextInput = () => {
    const {text, posting} = this.state;
    const disabled = posting || !text.trim();
    return (
      <ReactNative.View style={E.composer}>
        <components.Input
          maxLength={140}
          accessibilityLabel="写评论"
          style={E.input}
          placeholder={locales.COMMENT}
          onChangeText={this.textInputChange}
          onSubmitEditing={this.addComment}
          value={text}
          returnKeyType="send"
        />
        <ReactNative.Pressable
          accessibilityRole="button"
          accessibilityLabel="发送评论"
          accessibilityState={{disabled, busy: posting}}
          disabled={disabled}
          onPress={this.addComment}
          style={E.action}
        >
          {posting ? (
            <ReactNative.ActivityIndicator color={palette.accent} />
          ) : (
            <components.Icon
              name={icons.COMMENT_PLUS_OUTLINE}
              size={22}
              color={disabled ? palette.secondaryText : palette.accent}
            />
          )}
        </ReactNative.Pressable>
        <ReactNative.Pressable
          accessibilityRole="button"
          accessibilityLabel="打开网易云网页"
          onPress={this.toWebView}
          style={E.action}
        >
          <components.Icon name={icons.WEB} size={20} color={palette.secondaryText} />
        </ReactNative.Pressable>
      </ReactNative.View>
    );
  };
  toWebView = () => {
    const song = this.state.song;
    if (song) {
      const url = `https://music.163.com/#/song?id=${song.uid}`;
      this.props.navigation.navigate('WebViewPage', {
        url,
      });
    }
  };
  renderHeader = () => {
    const state = this.state;
    const {hotComments, total, song, api} = state;
    return (
      <ReactNative.View
        style={{
          flex: 1,
        }}
      >
        {song && (
          <SongRow
            disabled
            showArtwork
            song={song.song}
            album={song.album === '空' ? '' : song.album}
            singer={song.singer}
            img={song.img}
          />
        )}
        {api === providers.netEase && this.renderTextInput()}
        {hotComments.length > 0 && (
          <Text accessibilityRole="header" style={E.section}>
            {'热门评论 '}
            {hotComments.length}
          </Text>
        )}
        {hotComments.map((e, key) => {
          const a = formatItem.getFormattedItem(e, api);
          return (
            <CommentCard
              key={key}
              content={a.content}
              userAvatar={a.userAvatar}
              userName={a.userName}
              time={a.time}
              onUserInfo={() => {
                return this.onUserInfo(e);
              }}
            />
          );
        })}
        {total > 0 ? (
          <Text accessibilityRole="header" style={E.section}>
            所有评论 {total}
          </Text>
        ) : (
          <Text style={E.empty}>暂无评论</Text>
        )}
      </ReactNative.View>
    );
  };
  textInputChange = (text: string) => {
    this.setState({
      text,
    });
  };
  addComment = async () => {
    const {text, api, id} = this.state;
    if (this.posting || api !== providers.netEase || id == null || !text.trim()) return;
    this.posting = true;
    this.setState({posting: true});
    ReactNative.Keyboard.dismiss();
    try {
      const response = await services.Netease.comment_add({id, text: text.trim()});
      if (!this.mounted) return;
      if (response.code !== 200 || !response.comment) {
        throw new Error(response.message || locales.NETEASE_NOT_LOGIN);
      }
      const comment = {
        ...response.comment,
        beReplied: [],
        liked: false,
        likedCount: 0,
      };
      this.setState((previous) => ({
        hotComments: [],
        total: previous.total + 1,
        text: previous.text === text ? '' : previous.text,
        data: [comment, ...previous.data],
      }));
      this._scrollView?.scrollTo({
        y: 0,
      });
    } catch (error) {
      if (this.mounted) toast(errorMessage(error));
    } finally {
      this.posting = false;
      if (this.mounted) this.setState({posting: false});
    }
  };
  onWordsCloud = () => {
    const state = this.state;
    const e_hotComments = state.hotComments;
    if (!state.loadWordsCloudDone) {
      this.getCommentKeywords(e_hotComments);
    }
    this.setState({
      showWordscloud: true,
    });
  };
  onTop = () => {
    this._scrollView?.scrollToBegin();
  };
  NeteaseMore = async (id: TrackId, offset = 0) => {
    try {
      const response = await (this.state.isRadio
        ? services.Netease.comment_radio({
            id,
            offset,
          })
        : services.Netease.comment({
            id,
            offset,
          }));
      if (response?.comments) {
        const comments = response.comments;
        this.setState((previous) => ({
          data: [...previous.data, ...comments],
        }));
        this._scrollView?.endLoading?.(!response.comments.length);
      }
    } catch (error) {
      this._scrollView?.endLoading?.();
      toast(errorMessage(error));
    }
  };
  QQMusicMore = async (songid: TrackId, pagenum: number) => {
    try {
      const response = await services.QQMusic.song_comments({
        songid,
        pagenum,
      });
      if (!response?.comment) throw new Error('QQ 音乐评论响应缺少列表');
      const {comment} = response;
      const comment_commentlist = comment.commentlist;
      if (comment.commenttotal > 0) {
        this.setState({
          data: [...this.state.data, ...comment_commentlist],
        });
        this._scrollView?.endLoading();
      }
    } catch (error) {
      this._scrollView?.endLoading();
      toast(errorMessage(error));
    }
  };
  getMoreComment = () => {
    const state = this.state;
    const {api, id, offset} = state;
    if (id) {
      switch (api) {
        case providers.netEase:
          this.NeteaseMore(id, 30 * offset);
          break;
        case providers.qqMusic:
          this.QQMusicMore(id, offset);
      }
    }
  };
  getMore = () => {
    this.setState(
      {
        offset: this.state.offset + 1,
      },
      () => {
        this.getMoreComment();
      },
    );
  };
  _renderItem = ({item, index}: {item: CommentItem; index: number}) => {
    const o = formatItem.getFormattedItem(item, this.state.api);
    return (
      <CommentCard
        key={index}
        content={o.content}
        userName={o.userName}
        time={o.time}
        userAvatar={o.userAvatar}
        beReplieds={o.beReplieds}
        item={item}
        onUserInfo={this.onUserInfo}
      />
    );
  };
  onUserInfo = (e?: CommentItem | CommentReply) => {
    if (this.state.api === providers.netEase && e && isNeteaseComment(e)) {
      const userId = e.user.userId;
      this.props.navigation.navigate('UserInfo', {
        userId,
      });
    }
  };
  state: State = {
    data: [],
    loaded: false,
    api: providers.netEase,
    hotComments: [],
    total: 0,
    offset: 0,
    text: '',
    posting: false,
    showWordscloud: false,
    wordscloud: [],
    loadWordsCloudDone: false,
    noHotComments: false,
    isRadio: false,
  };
  componentDidMount() {
    this.mounted = true;
    this.init();
  }
  componentWillUnmount() {
    this.mounted = false;
    this.keywordRequest++;
  }
  render() {
    const state = this.state;
    const {loaded, data, showWordscloud, wordscloud, hotComments, song, total, loadWordsCloudDone} =
      state;
    return (
      <components.PageContainer
        largeTitle
        title={loaded ? `${locales.COMMENT} · ${total}` : locales.COMMENT}
        bold
        goBack={this.props.navigation.goBack}
        onTop={this.onTop}
        backIcon={{
          name: icons.WINDOW_CLOSE,
        }}
        rightIcon={
          loaded
            ? {
                name: icons.FIRE,
                onPress: this.onWordsCloud,
                accessibilityLabel: locales.COMMENT_KEYWORDS,
              }
            : undefined
        }
      >
        {loaded === false ? (
          <components.Spinkit />
        ) : (
          <reactNativeSpringScrollview.SpringScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{paddingBottom: 16}}
            ref={(t) => {
              this._scrollView = t;
            }}
            onLoading={this.getMore}
            loadingFooter={ParallaxList}
          >
            {this.renderHeader()}
            {data.map((item, index) =>
              this._renderItem({
                item,
                index,
              }),
            )}
          </reactNativeSpringScrollview.SpringScrollView>
        )}
        {showWordscloud && (
          <CommentAnalysis
            hotComments={hotComments}
            wordscloud={wordscloud}
            song={song}
            onClose={() => this.setState({showWordscloud: false})}
            loadWordsCloudDone={loadWordsCloudDone}
          />
        )}
      </components.PageContainer>
    );
  }
}
const E = ReactNative.StyleSheet.create({
  section: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
    fontSize: 19,
    fontWeight: '700',
    color: palette.text,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginVertical: 8,
    borderRadius: 12,
    backgroundColor: palette.surface,
  },
  input: {flex: 1, minHeight: 48, fontSize: 15, paddingHorizontal: 12},
  action: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
  empty: {marginHorizontal: 20, marginVertical: 18, color: palette.secondaryText},
});
export default CommentPage;
