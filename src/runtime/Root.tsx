// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {Component, useEffect, useState, useSyncExternalStore} from 'react';
import type {ReactNode} from 'react';
import {ActivityIndicator, Linking, Pressable, ScrollView, Text, View} from 'react-native';
import {GestureHandlerRootView} from 'react-native-gesture-handler';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {useDisplayColors} from '../host/shared/rewind-ui/theme/useDisplayColors';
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
  const colors = useDisplayColors();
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
  const button = (label: string, action: () => void, primary = false, accessibleName = label) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibleName}
      disabled={busy}
      accessibilityState={{disabled: busy}}
      onPress={action}
      style={({pressed}) => ({
        backgroundColor: primary ? colors.accent : colors.elevated,
        opacity: busy || pressed ? 0.7 : 1,
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 48,
        paddingHorizontal: 16,
        borderRadius: 14,
      })}
    >
      <Text
        style={{color: primary ? colors.onAccent : colors.text, fontSize: 16, fontWeight: '600'}}
      >
        {label}
      </Text>
    </Pressable>
  );
  return (
    <SafeAreaView style={{flex: 1, backgroundColor: colors.page}}>
      <ScrollView contentContainerStyle={{padding: 20, gap: 12}}>
        <Text
          accessibilityRole="header"
          style={{fontSize: 32, fontWeight: '700', color: colors.text}}
        >
          插件恢复
        </Text>
        {failure && (
          <Text accessibilityRole="alert" selectable style={{color: colors.danger, fontSize: 15}}>
            {failure}
          </Text>
        )}
        {retry && button('重试界面', retry, true)}
        {button('恢复默认组合', () => void run(runtime.restoreDefaults))}
        {button('安装插件', () => void run(runtime.install))}
        {busy && <ActivityIndicator color={colors.accent} />}
        {records.map((record) => {
          const name = record.manifest.name;
          const toggle = record.enabled ? '停用' : '启用';
          return (
            <View
              key={record.manifest.id}
              style={{gap: 8, backgroundColor: colors.bar, borderRadius: 16, padding: 14}}
            >
              <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
                <Text style={{color: colors.text, flex: 1, fontSize: 16, fontWeight: '600'}}>
                  {name}
                </Text>
                {button(
                  toggle,
                  () => void run(() => runtime.setEnabled(record.manifest.id, !record.enabled)),
                  false,
                  toggle + ' ' + name,
                )}
              </View>
              {record.error && (
                <Text selectable style={{color: colors.danger}}>
                  {record.error}
                </Text>
              )}
            </View>
          );
        })}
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
  const colors = useDisplayColors();
  const [attempt, restart] = useState(0);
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
  }, [attempt]);
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{flex: 1}}>
        {error && runtime ? (
          <Recovery
            runtime={runtime}
            error={error}
            retry={() => {
              if (ready) setError(undefined);
              else restart((n) => n + 1);
            }}
          />
        ) : !ready || !runtime ? (
          <ActivityIndicator
            color={colors.accent}
            style={{flex: 1, backgroundColor: colors.page}}
          />
        ) : (
          <Boundary runtime={runtime}>
            <App ctx={runtime.context} />
          </Boundary>
        )}
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}
