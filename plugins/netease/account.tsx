// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {useEffect, useState} from 'react';
import {ActivityIndicator, Image, Pressable, Text, View} from 'react-native';
import qrcode from 'qrcode-generator';
import * as z from 'zod';
import {request} from './index';

const status = z.object({
  code: z.number(),
  account: z.object({id: z.number()}).nullable().optional(),
  message: z.string().optional(),
});
const keyResponse = z.object({code: z.literal(200), unikey: z.string().min(1)});

export function AccountPage() {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({message: '', image: '', authorized: false, busy: true});
  useEffect(() => {
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = (value: typeof state) => {
      if (!abort.signal.aborted) setState(value);
    };
    const failed = (error: unknown) =>
      update({
        message: error instanceof Error ? error.message : String(error),
        image: '',
        authorized: false,
        busy: false,
      });
    async function poll(key: string, image: string) {
      const result = status.parse(
        await request(
          '/api/login/qrcode/client/login?type=3&key=' + encodeURIComponent(key),
          abort.signal,
          true,
        ),
      );
      if (abort.signal.aborted) return;
      if (result.code === 801 || result.code === 802) {
        update({
          message: result.code === 802 ? '请在网易云音乐中确认' : '使用网易云音乐扫码',
          image,
          authorized: false,
          busy: false,
        });
        timer = setTimeout(() => {
          void poll(key, image).catch(failed);
        }, 2000);
      } else if (result.code === 803) {
        const account = status.parse(await request('/api/nuser/account/get', abort.signal, true));
        if (account.code !== 200 || !account.account?.id)
          throw new Error('扫码成功后未取得账号会话');
        update({message: '已登录', image: '', authorized: true, busy: false});
      } else if (result.code === 800)
        update({message: '二维码已过期', image: '', authorized: false, busy: false});
      else throw new Error(result.message ?? '扫码失败（' + result.code + '）');
    }
    async function load() {
      update({message: '', image: '', authorized: false, busy: true});
      if (attempt === 0) {
        const result = status.parse(await request('/api/nuser/account/get', abort.signal, true));
        const authorized = result.code === 200 && !!result.account?.id;
        if (!authorized && result.code !== 301 && !(result.code === 200 && result.account === null))
          throw new Error('网易云账号状态异常（' + result.code + '）');
        update({message: authorized ? '已登录' : '未登录', image: '', authorized, busy: false});
        return;
      }
      const {unikey} = keyResponse.parse(
        await request('/api/login/qrcode/unikey?type=3', abort.signal, true),
      );
      const qr = qrcode(0, 'M');
      qr.addData('https://music.163.com/login?codekey=' + encodeURIComponent(unikey));
      qr.make();
      await poll(unikey, qr.createDataURL(6, 24));
    }
    void load().catch(failed);
    return () => {
      abort.abort();
      if (timer) clearTimeout(timer);
    };
  }, [attempt]);
  return (
    <View style={{padding: 20, gap: 16, alignItems: 'center'}}>
      {state.busy && <ActivityIndicator />}
      {state.image ? (
        <Image
          accessibilityLabel="网易云登录二维码"
          source={{uri: state.image}}
          style={{width: 248, height: 248}}
        />
      ) : null}
      {state.message ? (
        <Text selectable style={{color: '#202028'}}>
          {state.message}
        </Text>
      ) : null}
      {!state.busy && !state.authorized && (
        <Pressable accessibilityRole="button" onPress={() => setAttempt((value) => value + 1)}>
          <Text style={{padding: 12, color: '#6350aa'}}>
            {state.image ? '刷新二维码' : '扫码登录'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
