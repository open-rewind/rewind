// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Component, useEffect, useState, useSyncExternalStore} from 'react';
import type {ReactNode} from 'react';
import {ActivityIndicator, Linking, Pressable, ScrollView, Text, View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import App from '../host/rewind/src/App';
import {createRuntime} from './application';
import type {PluginRuntime} from './PluginRuntime';

// 界面服务使用进程内绑定。重建 Activity 时，新界面须等旧运行时释放这些绑定。
let runtimeReleased = Promise.resolve();

function Recovery({
  runtime,
  error,
  retry,
}: {
  runtime: PluginRuntime;
  error?: string;
  retry?: () => void;
}) {
  const records = useSyncExternalStore(runtime.subscribe, runtime.snapshot);
  const [failure, setFailure] = useState(error);
  const [busy, setBusy] = useState(false);
  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
      setFailure(undefined);
    } catch (reason) {
      setFailure(String(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={{flex: 1, backgroundColor: '#f5f5f8'}}>
      <ScrollView contentContainerStyle={{padding: 24, gap: 16}}>
        <Text style={{fontSize: 24, color: '#202028'}}>插件恢复</Text>
        {failure && (
          <Text selectable style={{color: '#a02020'}}>
            {failure}
          </Text>
        )}
        {retry && (
          <Pressable disabled={busy} onPress={retry}>
            <Text style={{padding: 12, color: '#6350aa'}}>重试界面</Text>
          </Pressable>
        )}
        <Pressable disabled={busy} onPress={() => void run(runtime.restoreDefaults)}>
          <Text style={{padding: 12, color: '#6350aa'}}>恢复默认组合</Text>
        </Pressable>
        <Pressable disabled={busy} onPress={() => void run(runtime.install)}>
          <Text style={{padding: 12, color: '#6350aa'}}>安装插件</Text>
        </Pressable>
        {records.map((record) => (
          <View key={record.manifest.id} style={{gap: 4}}>
            <Text style={{color: '#202028'}}>{record.manifest.name}</Text>
            {record.error && (
              <Text selectable style={{color: '#a02020'}}>
                {record.error}
              </Text>
            )}
            <Pressable
              disabled={busy}
              onPress={() =>
                void run(() => runtime.setEnabled(record.manifest.id, !record.enabled))
              }
            >
              <Text style={{paddingVertical: 12, color: '#6350aa'}}>
                {record.enabled ? '停用' : '启用'}
              </Text>
            </Pressable>
          </View>
        ))}
        {busy && <ActivityIndicator />}
      </ScrollView>
    </SafeAreaView>
  );
}

class Boundary extends Component<{runtime: PluginRuntime; children: ReactNode}, {error?: string}> {
  state: {error?: string} = {};
  static getDerivedStateFromError(error: Error) {
    return {error: error.message};
  }
  render() {
    return this.state.error ? (
      <Recovery
        runtime={this.props.runtime}
        error={this.state.error}
        retry={() => this.setState({error: undefined})}
      />
    ) : (
      this.props.children
    );
  }
}

export default function Root() {
  const [runtime, setRuntime] = useState<PluginRuntime>();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    const current = createRuntime();
    const previousRelease = runtimeReleased;
    let release!: () => void;
    runtimeReleased = new Promise<void>((resolve) => {
      release = resolve;
    });
    let active = true;
    setRuntime(current);
    setReady(false);
    setError(undefined);
    const report = (reason: unknown) => {
      if (active) setError(String(reason));
    };
    const started = previousRelease.then(async () => {
      if (!active) return;
      await current.start();
      if (active) setReady(true);
    });
    const install = (url: string | null | undefined) => {
      if (url && /^(content|file):/.test(url))
        void started
          .then(() => {
            if (active) return current.installUri(url);
          })
          .catch(report);
    };
    const link = Linking.addEventListener('url', ({url}) => install(url));
    void started
      .then(async () => {
        if (active) install(await Linking.getInitialURL());
      })
      .catch(report);
    return () => {
      active = false;
      link.remove();
      const dispose = () => current.dispose();
      void started.then(dispose, dispose).catch(console.error).finally(release);
    };
  }, []);
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{flex: 1}}>
        {error && runtime ? (
          <Recovery runtime={runtime} error={error} retry={() => setError(undefined)} />
        ) : !ready || !runtime ? (
          <ActivityIndicator style={{flex: 1}} />
        ) : (
          <Boundary runtime={runtime}>
            <App ctx={runtime.context} />
          </Boundary>
        )}
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
