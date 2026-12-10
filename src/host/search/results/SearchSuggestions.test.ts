import {jest} from '@jest/globals';
import assert from 'node:assert/strict';
import type {OnlineProvider} from '../../shared/catalog-ui/services/providers';
import type {SearchHistoryEntry} from '../../shared/rewind-ui/storage/models';
import type {SuggestionSource} from './SearchSuggestions';
type Groups = Awaited<ReturnType<SuggestionSource['load']>>;
async function suggestions(
  storage: {load(): Promise<SearchHistoryEntry[]>; remove(): Promise<void>} = {
    load: async () => [],
    remove: async () => {},
  },
) {
  jest.resetModules();
  const requests: {
    signal: AbortSignal;
    resolve(value: Groups): void;
    reject(reason: Error): void;
  }[] = [];
  const source = (api: OnlineProvider): SuggestionSource => ({
    details: api === 'netEase',
    load: (_query, signal) =>
      new Promise((resolve, reject) => {
        requests.push({signal, resolve, reject});
      }),
  });
  const dependencies = {
    'react-native': {
      useColorScheme: () => 'light',
      StyleSheet: {
        create: <T>(value: T) => value,
      },
      Pressable: undefined,
      View: undefined,
    },
    'lodash/debounce': <T extends (...args: never[]) => unknown>(callback: T) =>
      Object.assign(callback, {
        cancel() {},
      }),
    '../../shared/rewind-ui/components/FadingEdge': {},
    '../../shared/rewind-ui/components/Scrolling': {
      SpringScrollView: undefined,
    },
    '../../shared/rewind-ui/components': {
      Icon: undefined,
    },
    '../../shared/rewind-ui/components/Text': {},
    '../../shared/rewind-ui/components/MediaRow': {},
    '../../shared/rewind-ui/locales': {},
    '../../shared/rewind-ui/theme/constants': {
      palette: {},
    },
    '../../shared/rewind-ui/theme/icons': {},
    '../../shared/rewind-ui/storage': {
      storage,
    },
    '../../shared/rewind-ui/storage/keys': {},
    './sections': {
      SECTION_KEYS: {
        songs: 'songs',
        artists: 'artists',
        albums: 'albums',
        history: 'history',
      },
      SECTIONS: undefined,
      SECTION_NAMES: undefined,
    },
  };
  for (const [name, value] of Object.entries(dependencies))
    jest.unstable_mockModule(name, () => ({
      default: value,
      ...value,
    }));
  let Suggestions!: typeof import('./SearchSuggestions').default;
  await jest.isolateModulesAsync(async () => {
    Suggestions = (await import('./SearchSuggestions')).default;
  });
  const component = new Suggestions({
    query: '关键词',
    source: source('netEase'),
    focusing: true,
    historyVersion: 0,
    onSuggest() {},
  });
  component.setState = (update) => {
    component.state = {
      ...component.state,
      ...(typeof update === 'function' ? update(component.state, component.props) : update),
    };
  };
  return {
    component,
    requests,
    source,
  };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));
test('搜索建议切换来源后丢弃旧响应，清空输入和卸载也不会恢复旧建议', async () => {
  const {component, requests, source} = await suggestions();
  component.componentDidMount();
  const previous = component.props;
  Object.assign(component, {
    props: {
      ...previous,
      source: source('qqMusic'),
    },
  });
  component.componentDidUpdate(previous);
  assert.equal(requests[0].signal.aborted, true);
  requests[1].resolve({songs: [{name: 'QQ 建议'}], albums: [], artists: []});
  requests[0].resolve({songs: [{name: '旧建议'}], albums: [], artists: []});
  await tick();
  assert.deepEqual(component.state.songs, [
    {
      name: 'QQ 建议',
    },
  ]);
  const beforeClear = component.props;
  Object.assign(component, {
    props: {
      ...beforeClear,
      query: '',
    },
  });
  component.componentDidUpdate(beforeClear);
  assert.deepEqual(component.state.songs, []);
  const beforeNext = component.props;
  Object.assign(component, {
    props: {
      ...beforeNext,
      query: '新词',
    },
  });
  component.componentDidUpdate(beforeNext);
  component.componentWillUnmount();
  assert.equal(requests[2].signal.aborted, true);
  requests[2].resolve({songs: [{name: '迟到建议'}], albums: [], artists: []});
  await tick();
  assert.deepEqual(component.state.songs, []);
});
test('搜索建议错误保留可见原因，网易云歌手字段正确展示', async () => {
  const {component, requests} = await suggestions();
  component.componentDidMount();
  requests[0].reject(new Error('网络断开'));
  await tick();
  assert.ok(component.state.error);
  assert.match(component.state.error.message, /网络断开/);
  assert.equal(
    component.formatSuggestion(
      {
        name: '歌曲',
        artists: [
          {
            name: '歌手',
          },
        ],
      },
      'songs',
    ).subName,
    '歌手',
  );
  component.componentWillUnmount();
});
test('清空历史成功后，较早读取返回不会恢复已删除的历史', async () => {
  let finishRead!: (value: SearchHistoryEntry[]) => void;
  const {component} = await suggestions({
    load: () =>
      new Promise((resolve) => {
        finishRead = resolve;
      }),
    remove: async () => {},
  });
  component.mounted = true;
  const loading = component.loadHistory();
  await component.clearHistory();
  finishRead([
    {
      text: '旧历史',
      api: 'netEase',
    },
  ]);
  await loading;
  assert.deepEqual(component.state.history, []);
});

test('跨音源搜索建议可先展示已返回的来源，另一来源失败后仍保留结果', async () => {
  const {component, source, requests} = await suggestions();
  Object.assign(component, {
    props: {...component.props, sources: [source('netEase'), source('qqMusic')]},
  });
  component.componentDidMount();
  requests[1].resolve({songs: [], albums: [{name: '专辑', api: 'qqMusic'}], artists: []});
  await tick();
  assert.deepEqual(component.state.albums, [{name: '专辑', api: 'qqMusic'}]);
  requests[0].reject(new Error('网易云网络断开'));
  await tick();
  assert.equal(component.state.error, null);
  assert.equal(component.state.albums.length, 1);
  component.componentWillUnmount();
});

test('同名歌手的搜索建议归为一行并保留各自详情标识与封面', async () => {
  const {component, source, requests} = await suggestions();
  Object.assign(component, {
    props: {...component.props, sources: [source('netEase'), source('qqMusic')]},
  });
  component.componentDidMount();
  const netease = {id: 170, api: 'netEase' as const, name: 'Taylor Swift'};
  const qq = {
    mid: 'artist-mid',
    api: 'qqMusic' as const,
    name: 'TAYLOR SWIFT',
    artwork: 'https://cover.example/artist.jpg',
  };
  requests[0].resolve({songs: [], albums: [], artists: [netease]});
  requests[1].resolve({songs: [], albums: [], artists: [qq]});
  await tick();
  assert.deepEqual(component.state.artists, [
    {...netease, artwork: qq.artwork, alternatives: [netease, qq]},
  ]);
  component.componentWillUnmount();
});

test('同名歌曲的建议保留两个来源的播放标识', async () => {
  const {component, source, requests} = await suggestions();
  Object.assign(component, {
    props: {...component.props, sources: [source('netEase'), source('qqMusic')]},
  });
  component.componentDidMount();
  const song = {name: 'YOUNG', byline: '蔡徐坤'};
  const netease = {...song, id: 1, api: 'netEase' as const};
  const qq = {...song, mid: 'qq-mid', api: 'qqMusic' as const};
  requests[0].resolve({songs: [netease], albums: [], artists: []});
  requests[1].resolve({songs: [qq], albums: [], artists: []});
  await tick();
  assert.deepEqual(component.state.songs, [netease, qq]);
  component.componentWillUnmount();
});
