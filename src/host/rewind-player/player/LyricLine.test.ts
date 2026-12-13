import {jest} from '@jest/globals';
import React from 'react';
import renderer, {act} from 'react-test-renderer';
import LyricDataSource from './LyricDataSource';
import {getLyricIndex} from './lyricPosition';
import type {LyricRow} from '../../shared/rewind-ui/utils/parseLyric';
jest.unstable_mockModule('react-native', () => ({
  StyleSheet: {create: <T>(value: T) => value},
  FlatList: () => null,
  View: 'View',
}));
jest.unstable_mockModule('../../shared/rewind-ui/components/Text', () => ({default: () => null}));
jest.unstable_mockModule('../../shared/rewind-ui/theme/constants', () => ({
  DEVICE_WIDTH: 400,
  STATUS_BAR_HEIGHT: 0,
}));
jest.unstable_mockModule('../../shared/rewind-ui/locales/index', () => ({default: {}}));
const {default: LyricLine} = await import('./LyricLine');
const {default: VirtualLyricList} = await import('./VirtualLyricList');
Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});

test('播放时钟在同一行内推进时不刷新列表，切换高亮行时刷新', async () => {
  const renders = jest.spyOn(VirtualLyricList.prototype, 'render');
  const props: React.ComponentProps<typeof LyricLine> = {
    lyric: [
      {txt: '第一行', total: 0},
      {txt: '第二行', total: 5},
    ],
    currentTime: 0,
    getIndex: getLyricIndex,
    showTrans: false,
    hasTrans: false,
    changeShowTrans() {},
    changeFontSize() {},
    fontSize: 26,
    seekTo() {},
    onTap() {},
    playState: 'playing',
  };
  let tree!: renderer.ReactTestRenderer;
  try {
    await act(async () => {
      tree = renderer.create(React.createElement(LyricLine, props));
    });
    const initial = renders.mock.calls.length;
    await act(async () => {
      tree.update(React.createElement(LyricLine, {...props, currentTime: 1}));
    });
    expect(renders).toHaveBeenCalledTimes(initial);
    await act(async () => {
      tree.update(React.createElement(LyricLine, {...props, currentTime: 5}));
    });
    expect(renders).toHaveBeenCalledTimes(initial + 1);
  } finally {
    await act(async () => tree?.unmount());
    renders.mockRestore();
  }
});

test('歌词说明行不发送无效跳转，带时间行定位到当前行起点', () => {
  const seekTo = jest.fn();
  const shareLyric = jest.fn();
  const view = new LyricLine({
    lyric: [],
    currentTime: 0,
    getIndex: () => 0,
    showTrans: true,
    hasTrans: false,
    changeShowTrans() {},
    changeFontSize() {},
    fontSize: 15,
    seekTo,
    shareLyric,
    onTap() {},
    playState: 'paused',
  });
  const credit = view._renderItem({item: {txt: '翻译贡献者'}, index: 0});
  expect(credit.props.onPress).toBeUndefined();
  expect(credit.props.onLongPress).toBeUndefined();
  const line = view._renderItem({item: {txt: '歌词', total: 12}, index: 1});
  line.props.onLongPress?.();
  expect(shareLyric).toHaveBeenCalledWith(1);
  expect(seekTo).not.toHaveBeenCalled();
  line.props.onPress?.();
  expect(seekTo).toHaveBeenCalledWith(12);
});

test('暂停时首次打开歌词，以播放位置高亮并定位当前行', () => {
  const lyric: LyricRow[] = [
    {txt: '开头', total: 0},
    {txt: '当前行', total: 90},
  ];
  const view = new LyricLine({
    lyric,
    currentTime: 92,
    getIndex: getLyricIndex,
    showTrans: false,
    hasTrans: false,
    changeShowTrans() {},
    changeFontSize() {},
    fontSize: 15,
    seekTo() {},
    onTap() {},
    playState: 'paused',
  });
  const list = new VirtualLyricList({
    dataSource: new LyricDataSource(lyric),
    renderItem: () => null,
  });
  expect(view.state.index).toBe(1);
  list.scrollToIndex = jest.fn();
  view._list = list;
  view.setState = (update) => {
    view.state = {
      ...view.state,
      ...(typeof update === 'function' ? update(view.state, view.props) : update),
    };
  };
  view.componentDidMount();
  expect(view.state.index).toBe(1);
  expect(list.scrollToIndex).toHaveBeenCalledWith({index: 1, animated: false});
});

test('未测量的远端歌词行在布局就绪后重新居中定位', () => {
  const list = new VirtualLyricList({
    dataSource: new LyricDataSource(Array.from({length: 60}, (_, index) => String(index))),
    renderItem: () => null,
  });
  const props = list.render().props;
  const scrollToIndex = jest
    .fn()
    .mockImplementationOnce(() =>
      props.onScrollToIndexFailed({index: 52, averageItemLength: 0, highestMeasuredFrameIndex: -1}),
    )
    .mockImplementationOnce(() =>
      props.onScrollToIndexFailed({
        index: 52,
        averageItemLength: 56,
        highestMeasuredFrameIndex: 10,
      }),
    );
  const scrollToOffset = jest.fn();
  list.list = {scrollToIndex, scrollToOffset} as unknown as NonNullable<typeof list.list>;
  list.scrollToIndex({index: 52, animated: false});
  expect(scrollToOffset).not.toHaveBeenCalled();
  props.onContentSizeChange(320, 3000);
  expect(scrollToOffset).toHaveBeenCalledWith({offset: 52 * 56, animated: false});
  list.onViewableItemsChanged({viewableItems: [], changed: []});
  expect(scrollToIndex).toHaveBeenLastCalledWith({index: 52, animated: false, viewPosition: 0.5});
  expect(scrollToIndex).toHaveBeenCalledTimes(3);
});
