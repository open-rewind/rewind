import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {MusicComment, MusicSource, Track} from '@openrewind/music';
import {PageContainer, Icon} from '../rewind-ui/components';
import SongRow from '../rewind-ui/features/tracks/SongRow';
import {getContext} from '../rewind-ui/runtime';
import icons from '../rewind-ui/theme/icons';
import {palette} from '../rewind-ui/theme/constants';
import type {ScreenProps} from '../rewind-ui/navigation/types';
import locales from '../rewind-ui/locales';
import {errorMessage} from '../rewind-ui/utils/types';
import {toast} from '../rewind-ui/native/toast';
import {emojiStrip} from '../rewind-ui/utils';
import {toTrack} from './services/cordisTracks';
import {extractFullInfo} from './services/trackInfo';
import commentSegmentation from './comments/commentSegmentation';
import CommentCard from './comments/CommentCard';
import CommentAnalysis from './comments/CommentAnalysis';

interface State {
  items: readonly MusicComment[];
  hot: readonly MusicComment[];
  total?: number;
  cursor?: string;
  webUrl?: string;
  error?: string;
  loading: boolean;
  text: string;
  posting: boolean;
  analysis: boolean;
  words?: string[];
}
const empty: State = {items: [], hot: [], loading: true, text: '', posting: false, analysis: false};

export default class CommentPage extends React.PureComponent<ScreenProps<'CommentPage'>, State> {
  state: State = empty;
  private track?: Track;
  private source?: MusicSource;
  private lifetime = new AbortController();
  private unsubscribe?: () => unknown;
  private loading = false;
  private nextCursor?: string;
  private posting = false;
  private segmenting = false;
  private list: FlatList<MusicComment> | null = null;

  componentDidMount() {
    try {
      const {song, api} = this.props.route.params;
      this.track = toTrack(song, api);
      this.unsubscribe = getContext().sources.subscribe(this.bind);
      this.bind();
    } catch (error) {
      this.setState({loading: false, error: errorMessage(error)});
    }
  }
  componentWillUnmount() {
    this.lifetime.abort();
    this.unsubscribe?.();
  }
  private bind = () => {
    const source = getContext().sources.get(this.track!.ref.sourceId);
    if (source && source === this.source) return;
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.source = source;
    this.nextCursor = undefined;
    this.loading = this.posting = this.segmenting = false;
    this.setState({
      ...empty,
      loading: !!source?.comments,
      error: source?.comments ? undefined : '当前音源未提供评论',
      total: undefined,
      cursor: undefined,
      webUrl: undefined,
      words: undefined,
    });
    if (source?.comments) void this.load();
  };
  load = async (cursor?: string) => {
    const comments = this.source?.comments;
    if (!comments || !this.track || this.loading || cursor !== this.nextCursor) return;
    const {signal} = this.lifetime;
    this.loading = true;
    this.setState({loading: true, error: undefined});
    try {
      const page = await comments.list(this.track, {signal, cursor});
      if (signal.aborted) return;
      this.nextCursor = page.cursor;
      this.setState((previous) => {
        const ids = new Set(cursor ? previous.items.map((item) => item.id) : []);
        const nextItems = page.items.filter((item) => {
          if (item.id == null) return true;
          if (ids.has(item.id)) return false;
          ids.add(item.id);
          return true;
        });
        return {
          items: cursor ? [...previous.items, ...nextItems] : nextItems,
          total: page.total,
          cursor: page.cursor,
          loading: false,
          hot: cursor ? previous.hot : (page.hot ?? []),
          webUrl: page.webUrl ?? previous.webUrl,
        };
      });
    } catch (error) {
      if (!signal.aborted) this.setState({loading: false, error: errorMessage(error)});
    } finally {
      if (!signal.aborted) this.loading = false;
    }
  };
  addComment = async () => {
    const comments = this.source?.comments;
    const {text} = this.state;
    if (!comments?.post || !this.track || this.posting || !text.trim()) return;
    const {signal} = this.lifetime;
    this.posting = true;
    this.setState({posting: true});
    Keyboard.dismiss();
    try {
      const item = await comments.post(this.track, text.trim(), {signal});
      if (signal.aborted) return;
      this.setState((previous) => ({
        items: [item, ...previous.items],
        total: (previous.total ?? 0) + 1,
        text: previous.text === text ? '' : previous.text,
      }));
      this.list?.scrollToOffset({offset: 0});
    } catch (error) {
      if (!signal.aborted) toast(errorMessage(error));
    } finally {
      if (!signal.aborted) {
        this.posting = false;
        this.setState({posting: false});
      }
    }
  };
  openAnalysis = async () => {
    this.setState({analysis: true});
    if (this.segmenting || this.state.words) return;
    this.segmenting = true;
    const {signal} = this.lifetime;
    try {
      const words = await commentSegmentation.nlp(
        this.state.hot.map((item) => emojiStrip(item.content)),
      );
      if (!signal.aborted) this.setState({words});
    } catch (error) {
      if (!signal.aborted) {
        this.setState({analysis: false});
        toast(errorMessage(error));
      }
    } finally {
      if (!signal.aborted) this.segmenting = false;
    }
  };
  private openAuthor = (page: NonNullable<MusicComment['authorPage']>) =>
    getContext().ui.navigate(page.id, page.params);
  render() {
    const {navigation} = this.props;
    const {items, hot, cursor, loading, error, total, text, posting, webUrl, words, analysis} =
      this.state;
    const comments = this.source?.comments;
    const info = extractFullInfo(this.props.route.params.song);
    return (
      <PageContainer
        largeTitle
        title={total === undefined ? locales.COMMENT : locales.COMMENT + ' · ' + total}
        goBack={navigation.goBack}
        onTop={() => this.list?.scrollToOffset({offset: 0})}
        backIcon={{name: icons.WINDOW_CLOSE}}
        rightIcon={
          hot.length
            ? {
                name: icons.FIRE,
                onPress: this.openAnalysis,
                accessibilityLabel: locales.COMMENT_KEYWORDS,
              }
            : undefined
        }
      >
        <FlatList
          ref={(list) => {
            this.list = list;
          }}
          data={items}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(item, index) => item.id ?? String(index)}
          onEndReached={() => {
            if (cursor && !loading && !error) void this.load(cursor);
          }}
          renderItem={({item}) => <CommentCard item={item} open={this.openAuthor} />}
          ListHeaderComponent={
            <View>
              <SongRow
                disabled
                showArtwork
                song={info.song}
                album={info.album === '空' ? '' : info.album}
                singer={info.singer}
                img={info.img}
              />
              {comments?.post && total !== undefined && (
                <View style={styles.composer}>
                  <TextInput
                    accessibilityLabel="写评论"
                    placeholderTextColor={palette.secondaryText}
                    placeholder={locales.COMMENT}
                    maxLength={comments.maxLength}
                    value={text}
                    onChangeText={(value) => this.setState({text: value})}
                    onSubmitEditing={this.addComment}
                    returnKeyType="send"
                    style={styles.input}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="发送评论"
                    disabled={posting || !text.trim()}
                    style={styles.button}
                    onPress={this.addComment}
                  >
                    {posting ? (
                      <ActivityIndicator />
                    ) : (
                      <Icon
                        name={icons.COMMENT_PLUS_OUTLINE}
                        color={text.trim() ? palette.accent : palette.secondaryText}
                        size={22}
                      />
                    )}
                  </Pressable>
                  {webUrl && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="打开评论网页"
                      style={styles.button}
                      onPress={() => navigation.navigate('WebViewPage', {url: webUrl})}
                    >
                      <Icon name={icons.WEB} size={21} color={palette.secondaryText} />
                    </Pressable>
                  )}
                </View>
              )}
              {!!hot.length && (
                <Text accessibilityRole="header" style={styles.section}>
                  热门评论 {hot.length}
                </Text>
              )}
              {hot.map((item, index) => (
                <CommentCard key={item.id ?? index} item={item} open={this.openAuthor} />
              ))}
              {total !== undefined && (
                <Text accessibilityRole="header" style={styles.section}>
                  {total ? '所有评论 ' + total : '暂无评论'}
                </Text>
              )}
            </View>
          }
          ListFooterComponent={
            loading ? (
              <ActivityIndicator style={styles.footer} />
            ) : error ? (
              <View style={styles.footer}>
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
                {comments && (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.button}
                    onPress={() => void this.load(cursor)}
                  >
                    <Text style={styles.action}>重试</Text>
                  </Pressable>
                )}
              </View>
            ) : undefined
          }
        />
        {analysis && (
          <CommentAnalysis
            hotComments={hot}
            wordscloud={words ?? []}
            song={info}
            loadWordsCloudDone={words !== undefined}
            onClose={() => this.setState({analysis: false})}
          />
        )}
      </PageContainer>
    );
  }
}
const styles = StyleSheet.create({
  section: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
    color: palette.text,
    fontSize: 19,
    fontWeight: '700',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginVertical: 8,
    borderRadius: 12,
    backgroundColor: palette.surface,
  },
  input: {flex: 1, minHeight: 48, fontSize: 15, paddingHorizontal: 12, color: palette.text},
  button: {minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center'},
  action: {color: palette.accent},
  error: {color: palette.danger},
  footer: {padding: 18, alignItems: 'center'},
});
