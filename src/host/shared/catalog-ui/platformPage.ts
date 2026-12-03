// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Alert, AppState, Linking} from 'react-native';
import type {OnlineProvider} from './services/providers';
import {errorMessage} from '../rewind-ui/utils/types';

type PageKind = 'song' | 'artist' | 'playlist';

export async function offerPlatformPage(
  api: OnlineProvider,
  kind: PageKind,
  id: string,
  error: unknown,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const key = encodeURIComponent(id);
  let url =
    api === 'netEase'
      ? 'https://music.163.com/m/' + kind + '?id=' + key
      : kind === 'playlist'
        ? 'https://y.qq.com/n/ryqq/playlist/' + key
        : (kind === 'song'
            ? 'https://i2.y.qq.com/n3/other/pages/playsong/index.html?songmid='
            : 'https://i.y.qq.com/n2/m/share/details/singer.html?singermid=') + key;
  const name = api === 'netEase' ? '网易云音乐' : 'QQ 音乐';
  let label = '打开' + name + '页面';
  if (api === 'qqMusic' && kind !== 'playlist') {
    const route = kind === 'artist' ? 'ui/singer' : 'media/playSonglist';
    const params =
      kind === 'artist'
        ? {mid: id}
        : {song: [{songmid: id, type: '0'}], action: 'play', hideLoading: '1'};
    const appUrl = 'qqmusic://qq.com/' + route + '?p=' + encodeURIComponent(JSON.stringify(params));
    if (await Linking.canOpenURL(appUrl)) {
      url = appUrl;
      label = kind === 'song' ? '在 QQ 音乐中播放' : '在 QQ 音乐中打开';
    }
    signal.throwIfAborted();
  }
  return new Promise<boolean>((resolve, reject) => {
    let listener: ReturnType<typeof AppState.addEventListener> | undefined;
    const clean = () => {
      listener?.remove();
      signal.removeEventListener('abort', cancel);
    };
    const finish = (returned: boolean) => {
      clean();
      resolve(returned);
    };
    const cancel = () => finish(false);
    signal.addEventListener('abort', cancel, {once: true});
    Alert.alert(
      '收藏未完成',
      errorMessage(error),
      [
        {text: '取消', style: 'cancel', onPress: cancel},
        {
          text: label,
          onPress: () => {
            if (signal.aborted) return;
            let left = false;
            listener = AppState.addEventListener('change', (state) => {
              if (state !== 'active') left = true;
              else if (left) finish(true);
            });
            void Linking.openURL(url).catch((cause: unknown) => {
              clean();
              reject(cause);
            });
          },
        },
      ],
      {cancelable: true, onDismiss: cancel},
    );
  });
}
