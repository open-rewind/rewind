import {jest} from '@jest/globals';
import {Context} from '@openrewind/core';
import * as uiPlugin from '../../ui';
import type PlayerPresentation from './PlayerPresentation';
const tasks = new Map<number, () => void>();
let timerId = 0;
const save = jest.fn();
let autoFinish = true;
const pending: (() => void)[] = [];
class Value {
  callback?: (result: {finished: boolean}) => void;
  value: number;
  constructor(value: number) {
    this.value = value;
  }
  setValue(value: number) {
    this.value = value;
  }
  stopAnimation() {
    this.callback?.({finished: false});
    this.callback = undefined;
  }
}
jest.unstable_mockModule('react-native', () => ({
  Animated: {
    Value,
    timing: (value: Value, {toValue}: {toValue: number}) => ({
      start(done?: (result: {finished: boolean}) => void) {
        value.callback = done;
        const complete = () => {
          value.setValue(toValue);
          value.callback?.({finished: true});
          value.callback = undefined;
        };
        if (autoFinish) complete();
        else pending.push(complete);
      },
    }),
  },
  PanResponder: {create: () => ({panHandlers: {}})},
}));
jest.unstable_mockModule('../../shared/rewind-ui/theme/constants', () => ({
  DEVICE_WIDTH: 400,
  DEVICE_HEIGHT: 800,
}));
jest.unstable_mockModule('../../shared/rewind-ui/native/audioPlayer', () => ({default: {}}));
jest.unstable_mockModule('./timer', () => ({
  default: {
    setTimeout(callback: () => void) {
      tasks.set(++timerId, callback);
      return timerId;
    },
    clearTimeout(id: number) {
      tasks.delete(id);
    },
  },
}));
jest.unstable_mockModule('./lyricPreferences', () => ({default: {save}}));
const {default: Presentation, onReturnFromComment} = await import('./PlayerPresentation');

test('评论返回按打开时的标签栈恢复，切换标签和退出另一页评论都不展开播放器', async () => {
  const ctx = new Context();
  await ctx.use(uiPlugin).await();
  await ctx.inject(['ui'], (owner) => {
    owner.ui.registerPage({id: 'home', title: '主页', component: () => null});
    owner.ui.registerPage({
      id: 'comment',
      location: 'hidden',
      title: '评论',
      component: () => null,
    });
  });
  ctx.ui.selectStack('search');
  ctx.ui.navigate('comment', {track: 'a'});
  const restore = jest.fn();
  const stop = onReturnFromComment(ctx.ui, ctx.ui.stack().at(-1)!.key, restore);
  ctx.ui.selectStack('library');
  ctx.ui.navigate('comment', {track: 'b'});
  ctx.ui.back();
  ctx.ui.selectStack('search');
  expect(restore).not.toHaveBeenCalled();
  ctx.ui.back();
  expect(restore).toHaveBeenCalledTimes(1);
  stop();
  await ctx.fiber.dispose();
});

function createPresentation(reducedMotion = false) {
  type State = ReturnType<ConstructorParameters<typeof PlayerPresentation>[0]['getState']>;
  let state: State = {
    expanded: false,
    url: '',
    showLyric: false,
    lyricFontSize: 15,
    showTrans: true,
  };
  const seek = jest.fn();
  const presentation = new Presentation({
    reduceMotion: () => reducedMotion,
    getState: () => state,
    getSong: () => ({id: 1, name: '歌曲', al: {picUrl: 'https://cover'}}),
    update(update, onCommitted) {
      state = {...state, ...(typeof update === 'function' ? update(state) : update)};
      onCommitted?.();
    },
    seek,
  });
  presentation.syncPosition(10);
  return {presentation, seek, getState: () => state};
}
beforeEach(() => {
  tasks.clear();
  save.mockClear();
  autoFinish = true;
  pending.length = 0;
});

test('展开和收起不安排延迟显示任务', () => {
  const {presentation, getState} = createPresentation();
  presentation.open();
  expect(getState().expanded).toBe(true);
  expect(tasks.size).toBe(0);
  expect(presentation.onBackPress()).toBe(true);
  expect(getState().expanded).toBe(false);
  expect(tasks.size).toBe(0);
  expect(presentation.onBackPress()).toBe(false);
});

test('收起过程中保留歌词与封面，结束后重置歌词', () => {
  autoFinish = false;
  const {presentation, getState} = createPresentation();
  presentation.open();
  presentation.toggleLyric();
  const {url} = getState();
  presentation.close();
  expect(getState()).toMatchObject({expanded: false, showLyric: true, url});
  presentation.open();
  presentation.onDismissed();
  expect(getState()).toMatchObject({expanded: true, showLyric: true, url});
  presentation.close();
  presentation.onDismissed();
  presentation.open();
  expect(getState()).toMatchObject({expanded: true, showLyric: false});
  presentation.toggleLyric();
  presentation.toggleLyric();
  expect(getState().showLyric).toBe(false);
  presentation.dispose();
  expect(tasks.size).toBe(0);
});

test('减少动态效果时展开、歌词和收起立即完成', () => {
  autoFinish = false;
  const {presentation, getState} = createPresentation(true);
  presentation.open();
  presentation.toggleLyric();
  expect(getState()).toMatchObject({expanded: true, showLyric: true});
  presentation.close();
  presentation.onDismissed();
  expect(getState()).toMatchObject({expanded: false, showLyric: false});
  expect(pending).toHaveLength(0);
});

test('返回优先关闭歌词，显示偏好在状态提交后保存', () => {
  const {presentation, getState} = createPresentation();
  presentation.open();
  presentation.toggleLyric();
  expect(getState().showLyric).toBe(true);
  presentation.onBackPress();
  expect(getState()).toMatchObject({expanded: true, showLyric: false});
  presentation.toggleTranslation();
  presentation.changeFontSize(18);
  expect(getState()).toMatchObject({showTrans: false, lyricFontSize: 18});
  expect(save.mock.calls.map((call) => call[1])).toEqual([false, 18]);
  presentation.dispose();
  expect(tasks.size).toBe(0);
});

test('短距离拖动进度条发送定位，新一轮拖动取消旧计时', () => {
  const {presentation, seek} = createPresentation();
  const listener = jest.fn();
  const stop = presentation.position.subscribe(listener);
  presentation.slidingStart();
  presentation.syncPosition(11);
  expect(presentation.position.snapshot()).toBe(10);
  expect(listener).not.toHaveBeenCalled();
  presentation.slidingEnd(32);
  expect(presentation.position.snapshot()).toBe(32);
  expect(listener).toHaveBeenCalledTimes(1);
  expect(seek).toHaveBeenCalledWith(32);
  expect(tasks.size).toBe(1);
  presentation.slidingStart();
  expect(tasks.size).toBe(0);
  presentation.slidingEnd(40);
  expect(seek).toHaveBeenCalledWith(40);
  presentation.close();
  expect(presentation.sliding).toBe(false);
  stop();
  presentation.syncPosition(41);
  expect(presentation.position.snapshot()).toBe(41);
  expect(listener).toHaveBeenCalledTimes(2);
  presentation.dispose();
  expect(tasks.size).toBe(0);
});
