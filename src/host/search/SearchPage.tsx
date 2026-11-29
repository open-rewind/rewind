import React, {useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {TabBar, TabView} from 'react-native-tab-view';
import {PluginView} from '@openrewind/core';
import {Icon} from '../shared/rewind-ui/components';
import {toast} from '../shared/rewind-ui/native/toast';
import {getContext} from '../shared/rewind-ui/runtime';
import {palette} from '../shared/rewind-ui/theme/constants';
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
  const latestText = useRef(text);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [focusing, setFocusing] = useState(true);
  const [index, setIndex] = useState(0);
  const [historyVersion, setHistoryVersion] = useState(0);
  const updateText = (value: string) => {
    latestText.current = value;
    setText(value);
  };
  const submit = (value = latestText.current) => {
    const trimmed = value.trim();
    if (!trimmed) {
      input.current?.focus();
      return;
    }
    updateText(trimmed);
    setQuery(trimmed);
    setFocusing(false);
    Keyboard.dismiss();
    void searchHistory(trimmed, selected)
      .then(() => setHistoryVersion((version) => version + 1))
      .catch((error) => toast('保存搜索历史失败：' + errorMessage(error)));
  };
  const clear = () => {
    updateText('');
    setQuery('');
    setFocusing(true);
    input.current?.focus();
  };
  const results = () => <AggregateSearchResults key={query} query={query} sources={sources} />;
  return (
    <SafeAreaView edges={embedded ? [] : ['top']} style={styles.container}>
      <View style={styles.toolbar}>
        {!embedded && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="返回"
            onPress={() => navigation.goBack()}
            style={styles.button}
          >
            <Icon name={icons.ARROW_LEFT} color={palette.text} />
          </Pressable>
        )}
        <View style={styles.field}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="提交搜索"
            onPress={() => submit()}
            style={styles.button}
          >
            <Icon name={icons.MAGNIFY} size={22} color={palette.secondaryText} />
          </Pressable>
          <TextInput
            ref={input}
            autoFocus={!embedded}
            autoCorrect={false}
            accessibilityLabel="搜索音乐"
            value={text}
            style={styles.input}
            placeholder="歌曲、歌手、专辑"
            placeholderTextColor={palette.secondaryText}
            selectionColor={palette.accent}
            returnKeyType="search"
            underlineColorAndroid="transparent"
            onChangeText={updateText}
            onSubmitEditing={({nativeEvent}) => submit(nativeEvent.text)}
            onFocus={() => setFocusing(true)}
          />
          {!!text && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="清空关键词"
              onPress={clear}
              style={styles.button}
            >
              <Icon name={icons.WINDOW_CLOSE} size={20} color={palette.secondaryText} />
            </Pressable>
          )}
        </View>
      </View>
      <View>
        <ScrollView
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sources}
        >
          {[{id: 'all', name: '全部'}, ...available].map((source) => (
            <Pressable
              key={source.id}
              accessibilityRole="tab"
              accessibilityState={{selected: selected === source.id}}
              onPress={() => {
                setSelection(source.id);
                setIndex(0);
              }}
              style={styles.source}
            >
              <Text style={[styles.sourceLabel, selected === source.id && styles.selected]}>
                {source.name}
              </Text>
            </Pressable>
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
              if (scene.key === 'songs') return results();
              const entry = panels.find(({id}) => id === scene.key);
              return entry ? (
                <PluginView entry={entry} params={{query, activeIndex: index}} />
              ) : null;
            }}
          />
        ) : (
          results()
        ))
      )}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: palette.background},
  toolbar: {flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 4},
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderRadius: 14,
  },
  button: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
  input: {flex: 1, minHeight: 48, paddingVertical: 8, color: palette.text, fontSize: 16},
  sources: {paddingHorizontal: 20, gap: 6, paddingVertical: 4},
  source: {
    minHeight: 48,
    justifyContent: 'center',
  },
  sourceLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.secondaryText,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: palette.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  selected: {color: palette.onAccent, backgroundColor: palette.accent},
  tabBar: {backgroundColor: 'transparent', elevation: 0},
  indicator: {backgroundColor: palette.accent},
});
