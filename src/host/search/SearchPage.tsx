import React, {useMemo, useState, useSyncExternalStore} from 'react';
import {Keyboard, ScrollView, StyleSheet, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {TabBar, TabView} from 'react-native-tab-view';
import {PluginView} from '@openrewind/core';
import {
  Background,
  Icon,
  Input,
  TextButton,
  TouchableBorderless,
} from '../shared/rewind-ui/components';
import {toast} from '../shared/rewind-ui/native/toast';
import {getContext} from '../shared/rewind-ui/runtime';
import {COLORS} from '../shared/rewind-ui/theme/constants';
import icons from '../shared/rewind-ui/theme/icons';
import AggregateSearchResults from './results/AggregateSearchResults';
import SearchSuggestions from './results/SearchSuggestions';
import {searchHistory} from '../shared/rewind-ui/storage/history';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import type {ScreenProps} from '../shared/rewind-ui/navigation/types';

export default function SearchPage({
  navigation,
  route,
  embedded = false,
}: ScreenProps<'SearchPage'> & {embedded?: boolean}) {
  const ctx = getContext();
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const available = useSyncExternalStore(
    (listener) => {
      const stop = ctx.sources.subscribe(listener);
      return () => {
        void stop();
      };
    },
    () => ctx.sources.list(),
  );
  const [selection, setSelection] = useState<string>('all');
  const selected = available.some((source) => source.id === selection) ? selection : 'all';
  const sources = useMemo(
    () => (selected === 'all' ? available : available.filter((source) => source.id === selected)),
    [available, selected],
  );
  const panels = ctx.ui
    .entries('music.search.results')
    .filter(({ctx: owner}) => owner.pluginId === selected)
    .sort((left, right) => (left.order ?? 0) - (right.order ?? 0));
  const suggestionView = ctx.ui.entries('music.search.suggestions').find(({id}) => id === selected);
  const routes = [
    {key: 'songs', title: '单曲'},
    ...panels.map(({id, title}) => ({key: id, title})),
  ];
  const [text, setText] = useState(route.params?.text ?? '');
  const [query, setQuery] = useState('');
  const [focusing, setFocusing] = useState(true);
  const [index, setIndex] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const submit = (value = text) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setText(value);
    setQuery(trimmed);
    setFocusing(false);
    Keyboard.dismiss();
    void searchHistory(trimmed, selected)
      .then(() => setHistoryVersion((version) => version + 1))
      .catch((error) => toast('保存搜索历史失败：' + errorMessage(error)));
  };
  return (
    <SafeAreaView edges={embedded ? [] : ['top']} style={styles.container}>
      <Background />
      <View style={styles.toolbar}>
        {!embedded && (
          <TouchableBorderless
            accessibilityLabel="返回"
            onPress={() => navigation.goBack()}
            style={styles.button}
          >
            <Icon name={icons.ARROW_LEFT} />
          </TouchableBorderless>
        )}
        <Input
          autoFocus={!embedded}
          accessibilityLabel="搜索音乐"
          value={text}
          style={styles.input}
          placeholder="搜索歌曲、歌手、专辑"
          returnKeyType="search"
          onChangeText={setText}
          onSubmitEditing={() => submit()}
          onFocus={() => setFocusing(true)}
        />
        <TouchableBorderless
          accessibilityLabel="搜索"
          onPress={() => submit()}
          style={styles.button}
        >
          <Icon name={icons.MAGNIFY} size={22} />
        </TouchableBorderless>
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sources}
        >
          {[{id: 'all', name: '全部'}, ...available].map((source) => (
            <TextButton
              key={source.id}
              text={source.name}
              onPress={() => {
                setSelection(source.id);
                setIndex(0);
              }}
              style={[styles.source, selected === source.id && styles.selected]}
            />
          ))}
        </ScrollView>
      </View>
      {focusing ? (
        <View style={styles.container}>
          {suggestionView ? (
            <PluginView
              key={suggestionView.id}
              entry={suggestionView}
              params={{query: text, historyVersion, submit}}
            />
          ) : (
            <SearchSuggestions
              query={text}
              focusing
              historyVersion={historyVersion}
              onSuggest={(item) => {
                if ('text' in item) submit(item.text);
              }}
            />
          )}
        </View>
      ) : (
        query &&
        (panels.length ? (
          <TabView
            style={styles.container}
            navigationState={{index: Math.min(index, routes.length - 1), routes}}
            onIndexChange={setIndex}
            lazy
            renderTabBar={(props) => (
              <TabBar {...props} style={styles.tabBar} indicatorStyle={styles.indicator} />
            )}
            renderScene={({route: scene}) => {
              if (scene.key === 'songs')
                return <AggregateSearchResults query={query} sources={sources} />;
              const entry = panels.find(({id}) => id === scene.key);
              return entry ? (
                <PluginView entry={entry} params={{query, activeIndex: index}} />
              ) : null;
            }}
          />
        ) : (
          <AggregateSearchResults query={query} sources={sources} />
        ))
      )}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: {flex: 1},
  toolbar: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8},
  button: {width: 44, height: 48, alignItems: 'center', justifyContent: 'center'},
  input: {flex: 1, fontSize: 16},
  sources: {paddingHorizontal: 12, gap: 4},
  source: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 2,
    borderColor: 'transparent',
  },
  selected: {borderColor: COLORS.secondary},
  tabBar: {backgroundColor: 'transparent', elevation: 0},
  indicator: {backgroundColor: COLORS.secondary},
});
