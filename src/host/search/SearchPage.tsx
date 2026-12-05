import React, {useCallback, useMemo, useRef, useState, useSyncExternalStore} from 'react';
import {
  BackHandler,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import {useFocusEffect, useScrollToTop} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Clipboard from '@react-native-clipboard/clipboard';
import {TabBar, TabView} from 'react-native-tab-view';
import {PluginView} from '@openrewind/core';
import type {CatalogEntityKind, MusicSource} from '@openrewind/music';
import {Menu, MenuOption, MenuOptions, MenuTrigger} from 'react-native-popup-menu';
import {Icon} from '../shared/rewind-ui/components';
import {toast} from '../shared/rewind-ui/native/toast';
import {getContext} from '../shared/rewind-ui/runtime';
import {palette} from '../shared/rewind-ui/theme/constants';
import {displayColors} from '../shared/rewind-ui/theme/artworkColors';
import icons from '../shared/rewind-ui/theme/icons';
import AggregateSearchResults from './results/AggregateSearchResults';
import SearchSuggestions from './results/SearchSuggestions';
import type {SuggestionProps} from './results/SearchSuggestions';
import {catalogSuggestions} from './results/catalogSuggestions';
import LibrarySearch from './results/LibrarySearch';
import {searchHistory} from '../shared/rewind-ui/storage/history';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import type {ScreenProps} from '../shared/rewind-ui/navigation/types';
import locales from '../shared/rewind-ui/locales';
import {fromTrack} from '../shared/catalog-ui/services/cordisTracks';
import {playTracks} from '../shared/rewind-ui/player/commands';
import {officialCatalog} from '../shared/catalog-ui/services/officialCatalog';
import {sharedUrl} from '../shared/catalog-ui/services/sharedSongLink';
import PagedMediaList, {
  type MediaResultSource,
} from '../shared/rewind-ui/components/PagedMediaList';

const entityTabs = {
  singers: '艺人',
  albums: '专辑',
  playlists: '歌单',
  users: '用户',
} satisfies Record<CatalogEntityKind, string>;
const entityKinds = Object.keys(entityTabs) as CatalogEntityKind[];

function CatalogMatches({
  sources,
  query,
  kind,
}: {
  sources: readonly MusicSource[];
  query: string;
  kind: CatalogEntityKind;
}) {
  const {ui} = getContext();
  const feeds = useMemo(
    () =>
      sources.flatMap((source): MediaResultSource[] => {
        const entities = source.entities;
        if (!entities?.kinds.includes(kind)) return [];
        return [
          {
            id: source.id,
            name: source.name,
            async read(offset, signal) {
              const page = await entities.search(kind, query, {offset, signal});
              return {
                items: page.items.map(({page: target, ...item}) => ({
                  ...item,
                  round: kind === 'singers' || kind === 'users',
                  onPress: () => ui.navigate(target.id, target.params),
                })),
                next: page.next,
              };
            },
          },
        ];
      }),
    [sources, query, kind, ui],
  );
  return <PagedMediaList sources={feeds} />;
}

export default function SearchPage({
  navigation,
  route,
  embedded = false,
  onEditingChange,
}: ScreenProps<'SearchPage'> & {embedded?: boolean; onEditingChange?(active: boolean): void}) {
  const ctx = getContext();
  const colors = displayColors(useColorScheme() === 'light');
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
  const selected =
    selection === 'library' || available.some((source) => source.id === selection)
      ? selection
      : 'all';
  const library = selected === 'library';
  const sources = useMemo(
    () =>
      selected === 'all'
        ? available
        : available.filter((source) => source.id === (library ? 'org.openrewind.local' : selected)),
    [available, selected],
  );
  const previewSources = useMemo(
    () =>
      sources.flatMap((source) => {
        const suggestions = catalogSuggestions(source);
        return suggestions ? [suggestions] : [];
      }),
    [sources],
  );
  const panels = ctx.ui
    .entries('music.search.results')
    .filter(({ctx: owner}) => owner.pluginId === selected)
    .sort((left, right) => (left.order ?? 0) - (right.order ?? 0));
  const suggestionView =
    !previewSources.length &&
    ctx.ui.entries('music.search.suggestions').find(({id}) => id === selected);
  const scopes = [
    {id: 'all', name: locales.SEARCH_ALL_SOURCES},
    {id: 'library', name: locales.MUSIC_LIBRARY},
    ...available.filter(({id}) => id !== 'org.openrewind.local'),
  ];
  const scopeLabel = scopes.find(({id}) => id === selected)?.name ?? locales.SEARCH_ALL_SOURCES;
  const routes = [
    {key: 'songs', title: '单曲'},
    ...(!library
      ? entityKinds
          .filter((kind) => sources.some((source) => source.entities?.kinds.includes(kind)))
          .map((kind) => ({key: kind, title: entityTabs[kind]}))
      : []),
    ...panels.map(({id, title}) => ({key: id, title})),
  ];
  const [text, setText] = useState(route.params?.text ?? '');
  const [editing, setEditing] = useState(!embedded || Boolean(text));
  const browseList = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(browseList);
  const browseCatalog = officialCatalog(available.find(({id}) => id === 'org.openrewind.netease'));
  const categories =
    browseCatalog?.kind === 'netease' && ctx.ui.pages().some(({id}) => id === 'HotPlaylist')
      ? browseCatalog.api.playlist_category_names.slice(1, 25)
      : [];
  const latestText = useRef(text);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [focusing, setFocusing] = useState(true);
  const [resultType, setResultType] = useState('songs');
  const index = Math.max(
    0,
    routes.findIndex(({key}) => key === resultType),
  );
  const [historyVersion, setHistoryVersion] = useState(0);
  const endSearch = useCallback(() => {
    Keyboard.dismiss();
    latestText.current = '';
    setText('');
    setQuery('');
    setResultType('songs');
    setEditing(false);
    setFocusing(true);
    onEditingChange?.(false);
  }, [onEditingChange]);
  useFocusEffect(
    useCallback(() => {
      if (!embedded || !editing) return;
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        endSearch();
        return true;
      });
      return () => listener.remove();
    }, [embedded, editing, endSearch]),
  );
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
    if (sharedUrl(trimmed)) {
      Keyboard.dismiss();
      navigation.navigate('TrackLink', {text: trimmed});
      return;
    }
    updateText(trimmed);
    setEditing(true);
    onEditingChange?.(true);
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
  const onSuggest: SuggestionProps['onSuggest'] = (item, section) => {
    if ('text' in item) submit(item.text);
    else if (section === 'songs' && item.track) {
      Keyboard.dismiss();
      const song = fromTrack(item.track);
      void playTracks({song, tracks: [song], api: song.api, index: 0, type: 'insert'});
    } else if (section === 'songs') submit(item.name);
    else if (item.api && (item.id != null || item.mid)) {
      Keyboard.dismiss();
      navigation.navigate(section === 'artists' ? 'ArtistPage' : 'AlbumPage', {
        item,
        api: item.api,
      });
    }
  };
  const results = () =>
    library ? (
      <LibrarySearch key={query} ctx={ctx} query={query} sources={sources} />
    ) : (
      <AggregateSearchResults key={query} query={query} sources={sources} />
    );
  return (
    <SafeAreaView edges={embedded ? [] : ['top']} style={styles.container}>
      <View style={styles.toolbar}>
        {(!embedded || editing) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="返回"
            onPress={() => (embedded ? endSearch() : navigation.goBack())}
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
            placeholder="搜索音乐、歌单或用户"
            placeholderTextColor={palette.secondaryText}
            selectionColor={palette.accent}
            returnKeyType="search"
            underlineColorAndroid="transparent"
            onChangeText={updateText}
            onSubmitEditing={({nativeEvent}) => submit(nativeEvent.text)}
            onFocus={() => {
              setFocusing(true);
              setEditing(true);
              onEditingChange?.(true);
            }}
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
        {(!editing || !text) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="粘贴链接"
            onPress={() => {
              void Clipboard.getString()
                .then((value) => navigation.navigate('TrackLink', {text: value}))
                .catch(ctx.rewindUi.reportError);
            }}
            style={styles.button}
          >
            <Icon name="link-variant" color={palette.accent} />
          </Pressable>
        )}
      </View>
      {editing && (
        <View style={styles.scopeRow}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{selected: !library}}
            style={[styles.scopeTab, !library && styles.scopeSelected]}
            onPress={() => setSelection('all')}
          >
            <Text style={styles.scopeText}>
              {selected === 'all' || library ? locales.SEARCH_ALL_SOURCES : scopeLabel}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{selected: library}}
            style={[styles.scopeTab, library && styles.scopeSelected]}
            onPress={() => setSelection('library')}
          >
            <Text style={styles.scopeText}>{locales.MUSIC_LIBRARY}</Text>
          </Pressable>
          <Menu>
            <MenuTrigger
              accessibilityRole="button"
              accessibilityLabel={`${locales.SEARCH_SCOPE} · ${scopeLabel}`}
              customStyles={{triggerWrapper: styles.scope}}
            >
              <Icon name="filter-variant" size={20} color={palette.accent} />
            </MenuTrigger>
            <MenuOptions customStyles={{optionsContainer: styles.scopeMenu}}>
              {scopes.map(({id, name}) => (
                <MenuOption key={id} onSelect={() => setSelection(id)}>
                  <View style={styles.scopeOption} accessibilityState={{selected: selected === id}}>
                    <Text style={styles.optionText}>{name}</Text>
                    {selected === id && <Icon name="check" size={18} color={palette.accent} />}
                  </View>
                </MenuOption>
              ))}
            </MenuOptions>
          </Menu>
        </View>
      )}
      {!editing && categories.length ? (
        <ScrollView ref={browseList} contentContainerStyle={styles.categories}>
          {categories.map(({name}, index) => (
            <Pressable
              key={name}
              accessibilityRole="button"
              onPress={() => navigation.navigate('HotPlaylist', {category: name})}
              style={({pressed}) => [
                styles.category,
                {backgroundColor: categoryColors[index % categoryColors.length]},
                pressed && {opacity: 0.8},
              ]}
            >
              <Text style={styles.categoryText}>{name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : focusing ? (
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
              sources={previewSources}
              focusing
              historyVersion={historyVersion}
              onSuggest={onSuggest}
              onSubmit={submit}
            />
          )}
        </View>
      ) : (
        query &&
        (routes.length > 1 ? (
          <TabView
            style={styles.container}
            navigationState={{index, routes}}
            onIndexChange={(next) => setResultType(routes[next].key)}
            lazy
            renderTabBar={(props) => (
              <TabBar
                {...props}
                style={styles.tabBar}
                indicatorStyle={styles.indicator}
                activeColor={colors.accent}
                inactiveColor={colors.secondaryText}
              />
            )}
            renderScene={({route: scene}) => {
              if (scene.key === 'songs') return results();
              const kind = entityKinds.find((key) => key === scene.key);
              if (kind) return <CatalogMatches sources={sources} query={query} kind={kind} />;
              const entry = panels.find(({id}) => id === scene.key);
              return entry ? (
                <PluginView
                  entry={entry}
                  params={{query, activeIndex: index, active: scene.key === routes[index].key}}
                />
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
const categoryColors = [
  '#9d385e',
  '#00699a',
  '#695090',
  '#9e4932',
  '#34796f',
  '#645b9c',
  '#8f4e78',
  '#42658c',
];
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
  scopeRow: {
    marginHorizontal: 20,
    marginVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surface,
    borderRadius: 12,
  },
  scopeTab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  scopeSelected: {backgroundColor: palette.elevated},
  scopeText: {color: palette.text, fontSize: 14, fontWeight: '600'},
  categories: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 20,
    justifyContent: 'space-between',
    rowGap: 10,
  },
  category: {
    width: '48.5%',
    minHeight: 90,
    borderRadius: 8,
    justifyContent: 'flex-end',
    padding: 12,
  },
  categoryText: {fontSize: 17, fontWeight: '700', color: '#fff'},
  scope: {flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 4, paddingRight: 12},
  scopeMenu: {backgroundColor: palette.elevated, borderRadius: 12, padding: 4, width: 210},
  scopeOption: {
    minHeight: 44,
    paddingHorizontal: 10,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  optionText: {color: palette.text, fontSize: 15, flex: 1},
  tabBar: {backgroundColor: 'transparent', elevation: 0},
  indicator: {backgroundColor: palette.accent},
});
