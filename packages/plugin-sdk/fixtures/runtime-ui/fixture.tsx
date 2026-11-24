// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useState} from 'react';
import {DeviceEventEmitter, Image, Pressable, Text, View} from 'react-native';
import type {Context} from '@openrewind/core';
import pixel from './pixel.png';

export const manifest = {
  id: 'test.openrewind.runtime-fixture',
  name: '独立界面回归插件',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = manifest.id;
export const inject = ['ui'];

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
  ctx.ui.registerPage({
    id: 'test.runtime-fixture',
    title: '测试页面',
    order: -90,
    component: Counter,
  });
  ctx.ui.registerSlot('test.runtime-slot', {
    id: 'test.runtime-contribution',
    component: Contribution,
  });
}
