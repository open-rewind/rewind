import React, {useSyncExternalStore} from 'react';
import {useOptionalService} from '../rewind-ui/useOptionalService';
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
import type {Context} from '@openrewind/core';
import {PageContainer, Icon} from '../rewind-ui/components';
import {getContext} from '../rewind-ui/runtime';
import type {ScreenProps} from '../rewind-ui/navigation/types';
import locales from '../rewind-ui/locales';
import {errorMessage} from '../rewind-ui/utils/types';
import {toast} from '../rewind-ui/native/toast';
import CommentCard from './comments/CommentCard';
import {useDisplayColors} from '../rewind-ui/theme/useDisplayColors';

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
  sort?: 'hot' | 'latest';
  writeError?: string;
}
const empty: State = {items: [], hot: [], loading: true, text: '', posting: false};
type CommentProps = ScreenProps<'CommentPage'> & {
  ctx?: Context;
  dark?: boolean;
  onTotal?(total: number): void;
};

export default class CommentPage extends React.PureComponent<CommentProps, State> {
  state: State = empty;
  private track?: Track;
  private source?: MusicSource;
  private lifetime = new AbortController();
  private unsubscribe?: () => unknown;
  private loading = false;
  private nextCursor?: string;
  private posting = false;
  private liking = new Set<string>();
  private list: FlatList<MusicComment> | null = null;

  componentDidMount() {
    try {
      this.track = this.props.route.params.track;
      this.unsubscribe = this.ctx.sources.subscribe(this.bind);
      this.bind();
    } catch (error) {
      this.setState({loading: false, error: errorMessage(error)});
    }
  }
  componentWillUnmount() {
    this.lifetime.abort();
    this.unsubscribe?.();
  }
  private get ctx() {
    return this.props.ctx ?? getContext();
  }
  private bind = () => {
    const source = this.ctx.sources.get(this.track!.ref.sourceId);
    if (source && source === this.source) return;
    this.lifetime.abort();
    this.lifetime = new AbortController();
    this.source = source;
    this.nextCursor = undefined;
    this.loading = this.posting = false;
    this.liking.clear();
    this.setState({
      ...empty,
      loading: !!source?.comments,
      error: source?.comments ? undefined : '当前音源未提供评论',
      total: undefined,
      cursor: undefined,
      webUrl: undefined,
      sort: undefined,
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
      this.props.onTotal?.(page.total);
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
    this.setState({posting: true, writeError: undefined});
    Keyboard.dismiss();
    try {
      const item = await comments.post(this.track, text.trim(), {signal});
      if (signal.aborted) return;
      this.setState((previous) => ({
        items: [item, ...previous.items],
        total: (previous.total ?? 0) + 1,
        text: previous.text === text ? '' : previous.text,
        sort: 'latest',
      }));
      if (this.state.total !== undefined) this.props.onTotal?.(this.state.total);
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
  like = async (item: MusicComment) => {
    const id = item.id;
    const track = this.track;
    const comments = this.source?.comments;
    if (!id || !track || !comments?.setLiked || this.liking.has(id)) return;
    this.liking.add(id);
    const {signal} = this.lifetime;
    const liked = !item.liked;
    this.setState({writeError: undefined});
    try {
      await comments.setLiked(track, id, liked, {signal});
      if (signal.aborted) return;
      const update = (comment: MusicComment) =>
        comment.id === id
          ? {...comment, liked, likes: Math.max(0, (comment.likes ?? 0) + (liked ? 1 : -1))}
          : comment;
      this.setState((state) => ({items: state.items.map(update), hot: state.hot.map(update)}));
    } catch (error) {
      if (!signal.aborted) this.setState({writeError: errorMessage(error)});
    } finally {
      if (!signal.aborted) this.liking.delete(id);
    }
  };
  private openAuthor = (page: NonNullable<MusicComment['authorPage']>) =>
    this.ctx.ui.navigate(page.id, page.params);
  render() {
    const {navigation, dark, route} = this.props;
    const {total} = this.state;
    const panel = (
      <CommentPanel
        ctx={this.ctx}
        sourceId={route.params.track.ref.sourceId}
        login={(page) => {
          if (dark) navigation.goBack();
          this.ctx.ui.navigate(page, {login: true});
        }}
        title={route.params.track.title}
        dark={dark}
        state={this.state}
        comments={this.source?.comments}
        setList={(list) => {
          this.list = list;
        }}
        onAuthor={(page) => {
          if (dark) navigation.goBack();
          this.openAuthor(page);
        }}
        onLike={this.like}
        onSort={(sort) => {
          this.setState({sort});
          this.list?.scrollToOffset({offset: 0, animated: false});
        }}
        onText={(text) => this.setState({text})}
        onPost={this.addComment}
        load={this.load}
      />
    );
    if (dark) return panel;
    return (
      <PageContainer
        title={total === undefined ? locales.COMMENT : locales.COMMENT + ' · ' + total}
        goBack={navigation.goBack}
      >
        {panel}
      </PageContainer>
    );
  }
}

function CommentPanel({
  ctx,
  sourceId,
  login,
  title,
  dark,
  state,
  comments,
  setList,
  onAuthor,
  onLike,
  onSort,
  onText,
  onPost,
  load,
}: {
  ctx: Context;
  sourceId: string;
  login(page: string): void;
  title: string;
  dark?: boolean;
  state: State;
  comments?: MusicSource['comments'];
  setList(list: FlatList<MusicComment> | null): void;
  onAuthor(page: NonNullable<MusicComment['authorPage']>): void;
  onLike(item: MusicComment): Promise<void>;
  onSort(sort: 'hot' | 'latest'): void;
  onText(text: string): void;
  onPost(): void;
  load(cursor?: string): Promise<void>;
}) {
  const colors = useDisplayColors(dark);
  const accounts = useOptionalService(ctx, 'catalogAccounts');
  const account = useSyncExternalStore(
    (notify) => accounts?.subscribe(notify) ?? (() => {}),
    () => accounts?.get(sourceId),
  );
  const userId = useSyncExternalStore(
    (notify) => account?.subscribe(notify) ?? (() => {}),
    () => account?.snapshot().loginProfile?.userId,
  );
  const signIn = account && userId == null ? account.page : undefined;
  const {items, hot, cursor, loading, error, total, text, posting, writeError} = state;
  const sort = state.sort ?? (hot.length ? 'hot' : 'latest');
  return (
    <View style={[styles.panel, dark && {maxHeight: 590}]}>
      <View style={styles.top}>
        {dark && (
          <Text accessibilityRole="header" style={[styles.heading, {color: colors.text}]}>
            {locales.COMMENT}
            {total === undefined ? '' : ' · ' + total}
          </Text>
        )}
        <Text numberOfLines={1} style={{color: colors.secondaryText}}>
          {title}
        </Text>
        {!!hot.length && (
          <View style={styles.tabs}>
            {(['hot', 'latest'] as const).map((option) => (
              <Pressable
                key={option}
                accessibilityRole="tab"
                accessibilityState={{selected: option === sort}}
                onPress={() => onSort(option)}
                style={[
                  styles.pill,
                  {backgroundColor: option === sort ? colors.elevated : colors.bar},
                ]}
              >
                <Text style={{color: option === sort ? colors.accent : colors.secondaryText}}>
                  {option === 'hot' ? '热门' : '最新'}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      <FlatList
        ref={setList}
        data={sort === 'hot' ? hot : items}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item, index) => item.id ?? String(index)}
        onEndReached={() => {
          if (sort === 'latest' && cursor && !loading && !error) void load(cursor);
        }}
        renderItem={({item}) => (
          <CommentCard
            item={item}
            open={onAuthor}
            dark={dark}
            onLike={!signIn && comments?.setLiked ? () => void onLike(item) : undefined}
          />
        )}
        ListEmptyComponent={
          !loading && !error ? (
            <Text style={[styles.footer, {color: colors.secondaryText}]}>暂无评论</Text>
          ) : undefined
        }
        ListFooterComponent={
          loading ? (
            <ActivityIndicator style={styles.footer} color={colors.accent} />
          ) : error ? (
            <View style={styles.footer}>
              <Text accessibilityRole="alert" style={{color: colors.danger}}>
                {error}
              </Text>
              {comments && (
                <Pressable
                  accessibilityRole="button"
                  style={styles.button}
                  onPress={() => void load(cursor)}
                >
                  <Text style={{color: colors.accent}}>重试</Text>
                </Pressable>
              )}
            </View>
          ) : undefined
        }
      />
      {!!writeError && (
        <Text accessibilityRole="alert" style={[styles.footer, {color: colors.danger}]}>
          {writeError}
        </Text>
      )}
      {signIn && comments?.post && total !== undefined && (
        <Pressable accessibilityRole="button" style={styles.button} onPress={() => login(signIn)}>
          <Text style={{color: colors.accent}}>登录后发表评论</Text>
        </Pressable>
      )}
      {!signIn && comments?.post && total !== undefined && (
        <View style={[styles.composer, {backgroundColor: colors.elevated}]}>
          <TextInput
            accessibilityLabel="写评论"
            placeholderTextColor={colors.secondaryText}
            placeholder="写评论"
            maxLength={comments.maxLength}
            value={text}
            onChangeText={onText}
            onSubmitEditing={onPost}
            returnKeyType="send"
            style={[styles.input, {color: colors.text}]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="发送评论"
            disabled={posting || !text.trim()}
            style={styles.button}
            onPress={onPost}
          >
            {posting ? (
              <ActivityIndicator color={colors.accent} />
            ) : (
              <Icon
                name="send"
                color={text.trim() ? colors.accent : colors.secondaryText}
                size={21}
              />
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {flexShrink: 1, flexGrow: 1},
  top: {paddingHorizontal: 20, paddingVertical: 8, gap: 6},
  heading: {fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums']},
  tabs: {flexDirection: 'row', gap: 8},
  pill: {minHeight: 40, paddingHorizontal: 16, borderRadius: 999, justifyContent: 'center'},
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginVertical: 8,
    borderRadius: 16,
  },
  input: {flex: 1, minHeight: 48, fontSize: 15, paddingHorizontal: 12},
  button: {minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center'},
  footer: {padding: 18, alignItems: 'center'},
});
