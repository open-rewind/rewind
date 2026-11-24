// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useState} from 'react';
import {DeviceEventEmitter, Image, NativeModules, Pressable, Text, View} from 'react-native';
import type {Context} from '@openrewind/core';
import type {Track} from '@openrewind/music';
import pixel from './pixel.png';

export const manifest = {
  id: 'test.openrewind.runtime-fixture',
  name: '独立界面回归插件',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = manifest.id;
export const inject = ['pages', 'sources', 'ui'];

const track: Track = {
  ref: {sourceId: manifest.id, trackId: 'tone'},
  title: 'Rewind SDK Tone',
  artists: ['SDK'],
  durationMs: 8000,
};

function Counter() {
  const [count, setCount] = useState(0);
  const [image, setImage] = useState('测试图片加载中');
  return (
    <View style={{padding: 20, gap: 16}}>
      <Text accessibilityLabel={`测试计数 ${count}`}>{`测试计数 ${count}`}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="测试增加计数"
        onPress={() => setCount((value) => value + 1)}
        style={{padding: 16}}
      >
        <Text>测试增加计数</Text>
      </Pressable>
      <Image
        accessibilityLabel="测试真实图片"
        accessible
        source={{uri: pixel}}
        style={{width: 32, height: 32}}
        onLoad={() => setImage('测试图片已加载')}
        onError={({nativeEvent}) => setImage('测试图片失败 ' + nativeEvent.error)}
      />
      <Text accessibilityLabel={image}>{image}</Text>
    </View>
  );
}

function Contribution() {
  return <Text accessibilityLabel="测试唯一贡献">测试唯一贡献</Text>;
}

export function apply(ctx: Context) {
  ctx.effect(() => {
    DeviceEventEmitter.emit('test.openrewind.lifecycle', 'load');
    const listener = DeviceEventEmitter.addListener('test.openrewind.ping', () => {
      DeviceEventEmitter.emit('test.openrewind.lifecycle', 'response');
    });
    return () => {
      listener.remove();
      DeviceEventEmitter.emit('test.openrewind.lifecycle', 'dispose');
    };
  });
  ctx.pages.register({
    id: 'feature',
    title: '测试页面',
    component: Counter,
  });
  ctx.sources.register({
    id: manifest.id,
    name: '社区试听音源',
    playlists: {
      async list({signal}) {
        signal.throwIfAborted();
        return [{id: 'sdk', title: 'Rewind SDK Playlist', trackCount: 1}];
      },
      async tracks(id, {signal}) {
        signal.throwIfAborted();
        if (id !== 'sdk') throw new Error('测试歌单不存在');
        return [track];
      },
    },
    async search(query, {signal}) {
      signal.throwIfAborted();
      return {tracks: track.title.toLowerCase().includes(query.toLowerCase()) ? [track] : []};
    },
    async resolve(id, {signal}) {
      signal.throwIfAborted();
      if (id !== track.ref.trackId) throw new Error('测试曲目不存在');
      return {
        kind: 'media.uri',
        payload: {
          uri: 'file://' + NativeModules.RewindStorage.externalCacheDir + '/rewind-sdk-tone.wav',
        },
      };
    },
  });
  ctx.ui.registerSlot('test.runtime-slot', {
    id: 'test.runtime-contribution',
    component: Contribution,
  });
}
