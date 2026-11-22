import React, {useMemo, useState, useSyncExternalStore} from 'react';
import {Keyboard, ScrollView, StyleSheet, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {TabBar, TabView} from 'react-native-tab-view';
import {Background, Icon, Input, TextButton, TouchableBorderless} from '../components';
import {toast} from '../native/toast';
import {getContext} from '../runtime';
import {isOnlineProvider} from '../services/providers';
import {sourceIds} from '../services/cordisTracks';
import {COLORS} from '../theme/constants';
import icons from '../theme/icons';
import AlbumSearchResults from '../features/search/AlbumSearchResults';
import VideoSearchResults from '../features/search/VideoSearchResults';
import PlaylistSearchResults from '../features/search/PlaylistSearchResults';
import ArtistSearchResults from '../features/search/ArtistSearchResults';
import AggregateSearchResults from '../features/search/AggregateSearchResults';
import SearchSuggestions from '../features/search/SearchSuggestions';
import {searchHistory} from '../storage/history';
import {errorMessage} from '../utils/types';
import type {ScreenProps} from '../navigation/types';
import type {SuggestionItem} from '../features/search/SearchSuggestions';
import type {SectionKey} from '../features/search/sections';

const routes = [
  {key: 'songs', title: '单曲'},
  {key: 'artists', title: '歌手'},
  {key: 'albums', title: '专辑'},
  {key: 'playlists', title: '歌单'},
  {key: 'videos', title: 'MV'},
];
const entities = {
  artists: ArtistSearchResults,
  albums: AlbumSearchResults,
  playlists: PlaylistSearchResults,
  videos: VideoSearchResults,
};

export default function SearchPage({navigation, route}: ScreenProps<'SearchPage'>) {
  const ctx = getContext();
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
  const api =
    selected === sourceIds.netEase
      ? 'netEase'
      : selected === sourceIds.qqMusic
        ? 'qqMusic'
        : undefined;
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
    void searchHistory(trimmed, api ?? selected)
      .then(() => setHistoryVersion((version) => version + 1))
      .catch((error) => toast('保存搜索历史失败：' + errorMessage(error)));
  };
  const selectSuggestion = (item: SuggestionItem, section: SectionKey) => {
    if ('text' in item) submit(item.text);
    else if (section === 'songs') submit(item.name ?? '');
    else if (isOnlineProvider(api))
      navigation.navigate(section === 'artists' ? 'ArtistPage' : 'AlbumPage', {item, api});
  };
  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <Background />
      <View style={styles.toolbar}>
        <TouchableBorderless
          accessibilityLabel="返回"
          onPress={() => navigation.goBack()}
          style={styles.button}
        >
          <Icon name={icons.ARROW_LEFT} />
        </TouchableBorderless>
        <Input
          autoFocus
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
          <SearchSuggestions
            query={text}
            focusing
            historyVersion={historyVersion}
            api={api}
            onSuggest={selectSuggestion}
          />
        </View>
      ) : (
        query &&
        (api ? (
          <TabView
            style={styles.container}
            navigationState={{index, routes}}
            onIndexChange={setIndex}
            lazy
            renderTabBar={(props) => (
              <TabBar {...props} style={styles.tabBar} indicatorStyle={styles.indicator} />
            )}
            renderScene={({route: scene}) => {
              if (scene.key === 'songs')
                return <AggregateSearchResults query={query} sources={sources} />;
              const Result = entities[scene.key as keyof typeof entities];
              return <Result search={query} api={api} index={index} navigation={navigation} />;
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
