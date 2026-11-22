// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Component, useEffect, useState, useSyncExternalStore} from 'react';
import type {ReactNode} from 'react';
import {ActivityIndicator, Linking, Pressable, ScrollView, Text, View} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {PluginView, type UserInterface} from '@openrewind/core';
import {createRuntime} from './application';
import type {PluginRuntime} from './PluginRuntime';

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

function Surface({runtime, ui}: {runtime: PluginRuntime; ui: UserInterface}) {
  useSyncExternalStore(
    (listener) => ui.subscribe(listener),
    () => ui.getRevision(),
  );
  const root = ui.root();
  return root ? (
    <Boundary key={root.id} runtime={runtime}>
      <PluginView entry={root} />
    </Boundary>
  ) : (
    <Recovery runtime={runtime} />
  );
}

export default function Root() {
  const [runtime] = useState(createRuntime);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string>();
  useSyncExternalStore(runtime.subscribe, runtime.snapshot);
  useEffect(() => {
    let active = true;
    const report = (reason: unknown) => {
      if (active) setError(String(reason));
    };
    const install = (url: string | null | undefined) => {
      if (url && /^(content|file):/.test(url)) void runtime.installUri(url).catch(report);
    };
    const link = Linking.addEventListener('url', ({url}) => install(url));
    void runtime
      .start()
      .then(async () => {
        if (active) setReady(true);
        install(await Linking.getInitialURL());
      })
      .catch(report);
    return () => {
      active = false;
      link.remove();
      void runtime.dispose().catch(console.error);
    };
  }, [runtime]);
  const ui = runtime.context.get('ui');
  return (
    <SafeAreaProvider>
      <View style={{flex: 1}}>
        {error ? (
          <Recovery runtime={runtime} error={error} retry={() => setError(undefined)} />
        ) : !ready ? (
          <ActivityIndicator style={{flex: 1}} />
        ) : ui ? (
          <Surface runtime={runtime} ui={ui} />
        ) : (
          <Recovery runtime={runtime} />
        )}
      </View>
    </SafeAreaProvider>
  );
}
