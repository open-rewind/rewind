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
} from 'react-native';
import {useFocusEffect, useScrollToTop} from '@react-navigation/native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Clipboard from '@react-native-clipboard/clipboard';
import {TabView} from 'react-native-tab-view';
import {PluginView} from '@openrewind/core';
import type {CatalogEntityKind, MusicSource} from '@openrewind/music';
import {Icon} from '../shared/rewind-ui/components';
import ActionMenu from '../shared/rewind-ui/components/ActionMenu';
import ScopeChips from '../shared/rewind-ui/components/ScopeChips';
import SourceMark from '../shared/catalog-ui/SourceMark';
import BestSearchResult from './results/BestSearchResult';
import RecentSearches from './results/RecentSearches';
import {toast} from '../shared/rewind-ui/native/toast';
import {getContext} from '../shared/rewind-ui/runtime';
import {radius} from '../shared/rewind-ui/theme/tokens';
import type {DisplayColors} from '../shared/rewind-ui/theme/artworkColors';
import {useDisplayColors} from '../shared/rewind-ui/theme/useDisplayColors';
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
import {useOptionalService} from '../shared/rewind-ui/useOptionalService';
import BrowseCategories from './results/BrowseCategories';
import {sharedUrl} from '../shared/catalog-ui/services/sharedSongLink';
import {albumRoute, artistRoute} from '../shared/catalog-ui/services/entityRoutes';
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
const empty = [] as const;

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
  const colors = useDisplayColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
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
  const [selection, setSelection] = useState<string>(route.params?.scope ?? 'all');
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
    {id: 'all', name: '全部'},
    {id: 'library', name: locales.MUSIC_LIBRARY},
    ...available,
  ];
  const routes = [
    {key: 'songs', title: '综合'},
    ...(!library ? [{key: 'tracks', title: '单曲'}] : []),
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
  const discovery = useOptionalService(ctx, 'discovery');
  const sections = useSyncExternalStore(
    (listener) => {
      const stop = discovery?.subscribe(listener);
      return () => void stop?.();
    },
    () => discovery?.list() ?? empty,
  );
  const categories = sections.filter(
    (section) =>
      'slot' in section &&
      section.slot === 'categories' &&
      !!section.load &&
      sources.some(({id}) => id === section.sourceId) &&
      (!section.requiresAccount ||
        ctx.catalogAccounts.get(section.sourceId)?.snapshot().loginProfile?.userId != null),
  );
  const latestText = useRef(text);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [focusing, setFocusing] = useState(!embedded || Boolean(text));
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
    setFocusing(false);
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
  const pasteLink = () => {
    void Clipboard.getString()
      .then((value) => navigation.navigate('TrackLink', {text: value}))
      .catch(ctx.rewindUi.reportError);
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
      if (section === 'artists') {
        const artist = artistRoute(item.api, item);
        if (artist) navigation.navigate('ArtistPage', artist);
      } else {
        const album = albumRoute(item.api, item);
        if (album) navigation.navigate('AlbumPage', album);
      }
    }
  };
  const results = (overview = true) =>
    library ? (
      <LibrarySearch key={query} ctx={ctx} query={query} sources={sources} />
    ) : (
      <AggregateSearchResults
        key={query}
        query={query}
        sources={sources}
        header={overview ? <BestSearchResult query={query} sources={sources} /> : undefined}
      />
    );
  return (
    <SafeAreaView edges={embedded ? [] : ['top']} style={styles.container}>
      <View style={styles.toolbar}>
        {(!embedded || editing) && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="返回"
            onPress={() => (embedded ? endSearch() : navigation.goBack())}
            style={({pressed}) => [styles.button, styles.backButton, pressed && {opacity: 0.65}]}
          >
            <Icon name={icons.ARROW_LEFT} color={colors.text} />
          </Pressable>
        )}
        <View style={styles.field}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="提交搜索"
            onPress={() => submit()}
            style={styles.button}
          >
            <Icon name={icons.MAGNIFY} size={22} color={colors.secondaryText} />
          </Pressable>
          <TextInput
            ref={input}
            autoFocus={!embedded}
            autoCorrect={false}
            accessibilityLabel="搜索音乐"
            value={text}
            style={styles.input}
            placeholder="歌曲、艺人、专辑或粘贴链接"
            placeholderTextColor={colors.secondaryText}
            selectionColor={colors.accent}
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
          {text ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="清空关键词"
              onPress={clear}
              style={styles.button}
            >
              <Icon name={icons.WINDOW_CLOSE} size={20} color={colors.secondaryText} />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="粘贴链接"
              onPress={pasteLink}
              style={({pressed}) => [styles.paste, pressed && {opacity: 0.72}]}
            >
              <Icon name="link-variant" size={15} color={colors.accent} />
              <Text style={styles.pasteLabel}>链接</Text>
            </Pressable>
          )}
        </View>
      </View>
      {editing && focusing && (
        <ScopeChips
          items={scopes}
          selected={selected}
          onChange={setSelection}
          label={locales.SEARCH_SCOPE}
        />
      )}
      {editing && !focusing && !!query && (
        <View style={styles.resultBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.resultRail}
            accessibilityRole="tablist"
          >
            <ActionMenu
              label={locales.SEARCH_SCOPE}
              actions={scopes.map(({id, name}) => ({
                id,
                title: name,
                icon:
                  id === 'all'
                    ? 'layers-outline'
                    : id === 'library'
                      ? 'music-box-multiple'
                      : 'music-note',
                leading:
                  id !== 'all' && id !== 'library' ? <SourceMark id={id} name={name} /> : undefined,
                selected: id === selected,
                run: () => setSelection(id),
              }))}
              triggerStyle={[
                styles.scopeTrigger,
                {backgroundColor: selected !== 'all' ? colors.elevated : colors.bar},
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.chipLabel,
                  {color: selected !== 'all' ? colors.accent : colors.text},
                ]}
              >
                {scopes.find(({id}) => id === selected)?.name ?? '全部'}
              </Text>
              <Icon
                name="chevron-down"
                size={16}
                color={selected !== 'all' ? colors.accent : colors.secondaryText}
              />
            </ActionMenu>
            {routes.length > 1 && (
              <View style={[styles.divider, {backgroundColor: colors.hairline}]} />
            )}
            {routes.length > 1 &&
              routes.map((item) => {
                const active = item.key === routes[index].key;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="tab"
                    accessibilityState={{selected: active}}
                    onPress={() => setResultType(item.key)}
                    style={[styles.chip, {backgroundColor: active ? colors.accent : colors.bar}]}
                  >
                    <Text
                      style={[styles.chipLabel, {color: active ? colors.onAccent : colors.text}]}
                    >
                      {item.title}
                    </Text>
                  </Pressable>
                );
              })}
          </ScrollView>
        </View>
      )}
      {!editing ? (
        <ScrollView ref={browseList} contentContainerStyle={styles.categories}>
          <RecentSearches version={historyVersion} submit={submit} />
          {categories.map(
            (section) =>
              'slot' in section && (
                <BrowseCategories
                  key={section.id}
                  section={section}
                  source={ctx.sources.get(section.sourceId)?.name ?? section.sourceId}
                />
              ),
          )}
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
            renderTabBar={() => null}
            renderScene={({route: scene}) => {
              if (scene.key === 'songs') return results();
              if (scene.key === 'tracks') return results(false);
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
const createStyles = (colors: DisplayColors) =>
  StyleSheet.create({
    container: {flex: 1, backgroundColor: colors.page},
    toolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingTop: 4,
      paddingBottom: 6,
      gap: 4,
    },
    backButton: {marginLeft: -12, backgroundColor: 'transparent'},
    field: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.bar,
      borderRadius: radius.pill,
    },
    button: {width: 44, height: 48, alignItems: 'center', justifyContent: 'center'},
    paste: {
      minHeight: 34,
      marginRight: 7,
      paddingHorizontal: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.elevated,
    },
    pasteLabel: {fontSize: 12.5, color: colors.accent, fontWeight: '600'},
    input: {flex: 1, minHeight: 48, paddingVertical: 8, color: colors.text, fontSize: 15},
    resultBar: {paddingTop: 4, paddingBottom: 8},
    resultRail: {paddingHorizontal: 20, alignItems: 'center', gap: 8},
    chip: {
      minHeight: 38,
      paddingHorizontal: 14,
      borderRadius: radius.pill,
      justifyContent: 'center',
      alignItems: 'center',
    },
    chipLabel: {fontSize: 13.5, fontWeight: '600'},
    divider: {width: 0.5, height: 18, marginHorizontal: 2},
    scopeTrigger: {
      minHeight: 38,
      paddingHorizontal: 12,
      flexDirection: 'row',
      gap: 4,
      alignItems: 'center',
      borderRadius: radius.pill,
    },
    categories: {padding: 20},
  });
