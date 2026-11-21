import {useEffect, useState} from 'react';
import type {ComponentType} from 'react';
import {ActivityIndicator, AppState, DeviceEventEmitter, Text, View} from 'react-native';
import restart from '../native/restart';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import {initializeStorage, configureAudioCache} from '../storage';
import {activeComponents, ComponentsContext, type HostComponents} from '../plugins/components';
import {onRegistryChanged} from '../plugins/registryEvents';
import {selectPlaylistOwner} from '../storage/playlistFiles';
import {selectQueueOwner} from '../storage/lastQueue';
import {extensions} from '../plugins/runtime/extensions';

export default function Root() {
  const [App, setApp] = useState<ComponentType<{components?: HostComponents}> | null>(null);
  const [components, setComponents] = useState<HostComponents>({});
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => {
    let active = true;
    let generation = 0;
    let configuredEngine: string | undefined;
    let subscription: ReturnType<typeof onRegistryChanged> | undefined;
    let foreground: {remove(): void} | undefined;
    let removal: {remove(): void} | undefined;
    initializeStorage()
      .then(async () => {
        const {resumeRemoval, pendingRemoval} = await import('../plugins/removal');
        await resumeRemoval();
        const {applyDefaults, listSources} = await import('../plugins/sources');
        await applyDefaults();
        async function refresh() {
          const current = ++generation;
          const installed = await listSources();
          if (!active || generation !== current) return;
          await extensions.reconcile(
            installed.flatMap(({enabled, manifest}) =>
              enabled && manifest.role === 'extension' ? [manifest] : [],
            ),
          );
          if (!active || generation !== current) return;
          const next = activeComponents(installed);
          selectPlaylistOwner(next.playlist);
          selectQueueOwner(next.queue);
          if (next.engine && configuredEngine !== next.engine) await configureAudioCache();
          configuredEngine = next.engine;
          const {default: Application} =
            next.player || (next.queue && next.engine)
              ? await import('../App')
              : await import('../plugins/Shell');
          if (active && generation === current) {
            setComponents(next);
            setApp(() => Application);
          }
        }
        if (!active) return;
        const checkRemoval = async () => {
          const ids = await pendingRemoval();
          if (active && ids.length && AppState.currentState === 'active') restart.restart();
        };
        const check = () => checkRemoval().catch((reason) => setError(new Error(String(reason))));
        foreground = AppState.addEventListener('change', (state) => {
          if (state === 'active') check();
        });
        removal = DeviceEventEmitter.addListener('rewind.engineRemoved', check);
        subscription = onRegistryChanged(() => {
          refresh().catch((reason) => setError(new Error(String(reason))));
        });
        await refresh();
      })
      .catch((reason) => {
        console.error(reason);
        if (active) setError(reason instanceof Error ? reason : new Error(String(reason)));
      });
    return () => {
      active = false;
      subscription?.remove();
      foreground?.remove();
      removal?.remove();
      void extensions.reconcile([]);
    };
  }, []);
  return (
    <SafeAreaProvider>
      {App && !error ? (
        <SafeAreaView edges={['bottom']} style={{flex: 1, backgroundColor: '#000'}}>
          <ComponentsContext.Provider value={components}>
            <App components={components} />
          </ComponentsContext.Provider>
        </SafeAreaView>
      ) : (
        <View style={{flex: 1, backgroundColor: '#000', justifyContent: 'center', padding: 24}}>
          {error ? (
            <Text selectable style={{color: '#fff'}}>
              {'启动失败：' + error.message}
            </Text>
          ) : (
            <ActivityIndicator color="#fff" />
          )}
        </View>
      )}
    </SafeAreaProvider>
  );
}
