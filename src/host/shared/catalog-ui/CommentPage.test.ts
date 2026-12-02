import {jest} from '@jest/globals';
import type {SourceComments, MusicComment} from '@openrewind/music';
const list = jest.fn<SourceComments['list']>();
const post = jest.fn<NonNullable<SourceComments['post']>>();
const source = {id: 'source', comments: {list, post}};
const notices = jest.fn();
const segment = jest.fn<(texts: string[]) => Promise<string[]>>();
jest.unstable_mockModule('../rewind-ui/runtime', () => ({
  getContext: () => ({sources: {get: () => source, subscribe: () => () => {}}}),
}));
jest.unstable_mockModule('../rewind-ui/features/tracks/SongRow', () => ({default: undefined}));
jest.unstable_mockModule('../rewind-ui/native/toast', () => ({toast: notices}));
jest.unstable_mockModule('../rewind-ui/components', () => ({
  PageContainer: undefined,
  Icon: undefined,
  Input: undefined,
}));
jest.unstable_mockModule('../rewind-ui/locales', () => ({default: {}}));
jest.unstable_mockModule('../rewind-ui/utils', () => ({emojiStrip: (text: string) => text}));
jest.unstable_mockModule('./comments/commentSegmentation', () => ({default: {nlp: segment}}));
jest.unstable_mockModule('./services/cordisTracks', () => ({
  toTrack: () => ({ref: {sourceId: 'source', trackId: '1'}, title: '歌', artists: []}),
}));
jest.unstable_mockModule('./services/trackInfo', () => ({extractFullInfo: () => ({})}));
jest.unstable_mockModule('./comments/CommentCard', () => ({default: undefined}));
jest.unstable_mockModule('./comments/CommentAnalysis', () => ({default: undefined}));
jest.unstable_mockModule('../rewind-ui/theme/constants', () => ({palette: {}}));
jest.unstable_mockModule('react-native', () => ({
  ActivityIndicator: undefined,
  FlatList: undefined,
  Pressable: undefined,
  Text: undefined,
  TextInput: undefined,
  View: undefined,
  Keyboard: {dismiss() {}},
  StyleSheet: {create: <T>(v: T) => v},
}));
const {default: CommentPage} = await import('./CommentPage');
const item: MusicComment = {id: 'one', content: 'Hello world'};
async function open() {
  const page = new CommentPage({
    route: {key: 'comment', name: 'CommentPage', params: {song: {id: 1}, api: 'source'}},
    navigation: {goBack() {}, navigate() {}},
  });
  page.setState = (update) => {
    page.state = {
      ...page.state,
      ...(typeof update === 'function' ? update(page.state, page.props) : update),
    };
  };
  page.componentDidMount();
  await Promise.resolve();
  return page;
}
beforeEach(() => {
  list.mockReset().mockResolvedValueOnce({items: [item], hot: [item], total: 2, cursor: 'page2'});
  post.mockReset();
  notices.mockClear();
  segment.mockReset();
});
test('评论续页失败保留游标和首屏，使用原游标重试，最后一页结束加载', async () => {
  const page = await open();
  list.mockRejectedValueOnce(new Error('网络失败'));
  await page.load(page.state.cursor);
  expect(page.state).toMatchObject({
    items: [item],
    cursor: 'page2',
    error: '网络失败',
    loading: false,
  });
  list.mockResolvedValueOnce({items: [{content: '第二条'}], total: 2});
  await page.load(page.state.cursor);
  expect(list.mock.calls.map(([, options]) => options.cursor)).toEqual([
    undefined,
    'page2',
    'page2',
  ]);
  expect(page.state.items).toHaveLength(2);
  expect(page.state.cursor).toBeUndefined();
  page.componentWillUnmount();
});
test('评论失败保留草稿，成功后更新总数，防止重复发送', async () => {
  const page = await open();
  page.state.text = '评论草稿';
  post.mockRejectedValueOnce(new Error('发送失败'));
  await Promise.all([page.addComment(), page.addComment()]);
  expect(post).toHaveBeenCalledTimes(1);
  expect(page.state.text).toBe('评论草稿');
  expect(notices).toHaveBeenCalledWith('发送失败');
  post.mockResolvedValueOnce({content: '评论草稿'});
  await page.addComment();
  expect(page.state).toMatchObject({text: '', total: 3, posting: false});
  expect(page.state.items[0].content).toBe('评论草稿');
  page.componentWillUnmount();
});
test('热词保留英文词间空格，重复操作复用请求，退出后丢弃结果', async () => {
  const page = await open();
  let done!: (words: string[]) => void;
  segment.mockImplementation(
    () =>
      new Promise((resolve) => {
        done = resolve;
      }),
  );
  const pending = page.openAnalysis();
  await page.openAnalysis();
  expect(segment.mock.calls).toEqual([[['Hello world']]]);
  page.componentWillUnmount();
  done(['音乐']);
  await pending;
  expect(page.state.words).toBeUndefined();
});
