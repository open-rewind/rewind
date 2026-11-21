// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import React, {useEffect, useState} from 'react';
import {Image, View} from 'react-native';
import qrcode from 'qrcode-generator';
import {PageContainer, TextButton} from '../components';
import Text from '../components/Text';
import {errorMessage} from '../utils/types';
import {clearSession, sourceAccount} from './sources';

export default function SourceAccountPage({
  id,
  title,
  goBack,
}: {
  id: string;
  title: string;
  goBack(): void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [image, setImage] = useState('');
  const [status, setStatus] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const signal = controller.signal;
    async function request(action: 'status' | 'begin' | 'poll', previous?: string) {
      try {
        const result = await sourceAccount(id, action, previous, signal);
        if (signal.aborted) return;
        if (result.state === 'waiting' || result.state === 'confirm') {
          const key = result.key || previous;
          if (!key || (!previous && !result.url)) throw new Error('音源未返回有效的登录二维码');
          if (result.url) {
            const qr = qrcode(0, 'M');
            qr.addData(result.url);
            qr.make();
            setImage(qr.createDataURL(6, 24));
          }
          setStatus(result.state === 'confirm' ? '请在手机上确认登录' : '使用平台应用扫码');
          timer = setTimeout(() => request('poll', key), 2000);
        } else {
          setAuthorized(result.state === 'authorized');
          setImage('');
          setStatus(
            {signedOut: '未登录', authorized: '已登录', expired: '二维码已过期'}[result.state],
          );
          setBusy(false);
        }
      } catch (error) {
        if (!signal.aborted) {
          setImage('');
          setStatus(errorMessage(error));
          setBusy(false);
        }
      }
    }
    setBusy(true);
    setImage('');
    setStatus('');
    void request(attempt ? 'begin' : 'status');
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [attempt, id]);
  async function signOut() {
    setBusy(true);
    try {
      await clearSession(id);
      setAuthorized(false);
      setStatus('未登录');
    } catch (error) {
      setStatus(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <PageContainer title={title} goBack={goBack}>
      <View style={{alignItems: 'center', padding: 20, gap: 16}}>
        {image ? (
          <Image
            accessibilityLabel="登录二维码"
            style={{width: 248, height: 248}}
            source={{uri: image}}
          />
        ) : null}
        {status ? <Text>{status}</Text> : null}
        {!busy && (
          <TextButton
            text={authorized ? '退出本机会话' : '扫码登录'}
            onPress={authorized ? signOut : () => setAttempt((a) => a + 1)}
          />
        )}
      </View>
    </PageContainer>
  );
}
