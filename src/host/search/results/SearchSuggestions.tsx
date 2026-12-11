import {themedStyles} from '../../shared/rewind-ui/theme/useDisplayColors';
import {DisplayThemeContext} from '@openrewind/core';
import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import debounce from 'lodash/debounce';
import {SpringScrollView} from '../../shared/rewind-ui/components/Scrolling';
import {Icon} from '../../shared/rewind-ui/components';
import MediaRow from '../../shared/rewind-ui/components/MediaRow';
import Text from '../../shared/rewind-ui/components/Text';
import locales from '../../shared/rewind-ui/locales';
import icons from '../../shared/rewind-ui/theme/icons';
import {storage} from '../../shared/rewind-ui/storage';
import keys from '../../shared/rewind-ui/storage/keys';
import {SECTIONS, SECTION_KEYS, SECTION_NAMES} from './sections';
import type {SectionKey} from './sections';
import type {Artist} from '../../shared/catalog-ui/services/track';
import type {OnlineProvider} from '../../shared/catalog-ui/services/providers';
import type {SearchEntity} from '../../shared/catalog-ui/services/searchEntities';
import type {SearchHistoryEntry} from '../../shared/rewind-ui/storage/models';
import type {Track} from '@openrewind/music';
export interface Suggestion extends SearchEntity {
  track?: Track;
  artists?: Artist[];
  name?: string;
  api?: OnlineProvider;
  artwork?: string;
  byline?: string;
  sourceName?: string;
  alternatives?: readonly Suggestion[];
}
export type SuggestionItem = Suggestion | SearchHistoryEntry;
export interface SuggestionSource {
  details?: boolean;
  load(
    query: string,
    signal: AbortSignal,
  ): Promise<{
    songs: Suggestion[];
    albums: Suggestion[];
    artists: Suggestion[];
  }>;
}
export interface SuggestionProps {
  query: string;
  source?: SuggestionSource;
  sources?: readonly SuggestionSource[];
  focusing: boolean;
  historyVersion?: number;
  onSuggest(item: SuggestionItem, section: SectionKey): void;
  onSubmit?(query: string): void;
}
interface State {
  songs: Suggestion[];
  albums: Suggestion[];
  artists: Suggestion[];
  history: SearchHistoryEntry[];
  error: Error | null;
  expanded?: string;
}

const normalize = (value?: string | null) => value?.normalize('NFKC').trim().toLocaleLowerCase();

function mergeSuggestions(items: Suggestion[], section: 'songs' | 'artists' | 'albums') {
  if (section === 'songs') return items;
  const byTitle = new Map<string, Suggestion[]>();
  const keys = items.map((item) => {
    const title = normalize(item.name);
    const artist = normalize(item.byline ?? item.artist?.name ?? item.artists?.[0]?.name);
    if (!item.api || !title || (section !== 'artists' && !artist)) return undefined;
    const key = JSON.stringify([title, section === 'artists' ? null : artist]);
    const previous = byTitle.get(key);
    if (previous) previous.push(item);
    else byTitle.set(key, [item]);
    return key;
  });
  return items.flatMap((item, index) => {
    const key = keys[index];
    const matches = key ? byTitle.get(key) : undefined;
    if (
      !matches ||
      matches.length < 2 ||
      new Set(matches.map(({api}) => api)).size !== matches.length
    )
      return [item];
    if (matches[0] !== item) return [];
    return [
      {
        ...item,
        artwork: matches.find(({artwork}) => artwork)?.artwork,
        alternatives: matches,
      },
    ];
  });
}

export default class SearchSuggestions extends React.PureComponent<SuggestionProps, State> {
  static contextType = DisplayThemeContext;

  mounted = false;
  state: State = {songs: [], albums: [], artists: [], history: [], error: null};
  requestId = 0;
  historyRequest = 0;
  private request?: AbortController;
  fetchSuggestions = debounce(
    (query: string, sources: readonly SuggestionSource[], request: number) =>
      this.loadSuggestions(query, sources, request),
    180,
  );

  componentDidMount() {
    this.mounted = true;
    this.loadHistory();
    this.updateQuery();
  }

  componentDidUpdate(previous: SuggestionProps) {
    if (
      previous.query !== this.props.query ||
      previous.source !== this.props.source ||
      previous.sources !== this.props.sources ||
      previous.focusing !== this.props.focusing
    )
      this.updateQuery();
    if (
      (!previous.focusing && this.props.focusing) ||
      previous.historyVersion !== this.props.historyVersion
    )
      this.loadHistory();
  }

  componentWillUnmount() {
    this.mounted = false;
    this.requestId++;
    this.request?.abort();
    this.fetchSuggestions.cancel();
  }

  updateQuery = () => {
    const request = ++this.requestId;
    this.request?.abort();
    this.fetchSuggestions.cancel();
    this.setState({songs: [], albums: [], artists: [], error: null, expanded: undefined});
    const query = this.props.query.trim();
    const sources = this.props.sources ?? (this.props.source ? [this.props.source] : []);
    if (this.props.focusing && query && sources.length)
      this.fetchSuggestions(query, sources, request);
  };

  loadSuggestions = async (
    query: string,
    sources: readonly SuggestionSource[],
    request: number,
  ) => {
    const controller = (this.request = new AbortController());
    const loaded = new Map<SuggestionSource, Awaited<ReturnType<SuggestionSource['load']>>>();
    const failures: unknown[] = [];
    await Promise.all(
      sources.map(async (source) => {
        try {
          const result = await source.load(query, controller.signal);
          if (request !== this.requestId) return;
          loaded.set(source, result);
          const suggestions = (key: 'songs' | 'artists' | 'albums') =>
            mergeSuggestions(
              sources.flatMap((item) => loaded.get(item)?.[key].slice(0, 3) ?? []),
              key,
            );
          this.setState({
            songs: suggestions('songs'),
            artists: suggestions('artists'),
            albums: suggestions('albums'),
            error: null,
          });
        } catch (error) {
          if (request === this.requestId) failures.push(error);
        }
      }),
    );
    if (request === this.requestId && failures.length === sources.length)
      this.setState({
        error: new Error(
          failures
            .map((error) => (error instanceof Error ? error.message : String(error)))
            .join('\n'),
        ),
      });
  };

  loadHistory = async () => {
    const request = ++this.historyRequest;
    try {
      const history = await storage.load<SearchHistoryEntry[]>({key: keys.searchHistory});
      if (this.mounted && request === this.historyRequest) this.setState({history});
    } catch (error) {
      if (this.mounted && !(error instanceof Error && error.name === 'NotFoundError'))
        this.setState({error: error instanceof Error ? error : new Error(String(error))});
    }
  };

  clearHistory = async () => {
    const request = ++this.historyRequest;
    try {
      await storage.remove({key: keys.searchHistory});
      if (this.mounted && request === this.historyRequest) this.setState({history: []});
    } catch (error) {
      if (this.mounted)
        this.setState({error: error instanceof Error ? error : new Error(String(error))});
    }
  };

  formatSuggestion(
    item: SuggestionItem,
    section: SectionKey,
  ): {name?: string; subName?: string; transName?: string} {
    if ('text' in item) return {name: item.text};
    if (!item.api && !this.props.source?.details) return {name: item.name};
    if (section === SECTION_KEYS.songs)
      return {
        name: item.name,
        subName: [item.byline ?? item.artists?.[0]?.name, item.sourceName]
          .filter(Boolean)
          .join(' · '),
        transName: item.transNames?.[0],
      };
    if (section === SECTION_KEYS.albums)
      return {name: item.name, subName: item.byline ?? item.artist?.name};
    return {name: item.name, subName: item.alias?.[0]};
  }

  renderSection = (section: SectionKey) => {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const styles = resolveStyles(themeColors);

    const query = this.props.query.trim().toLocaleLowerCase();
    const items =
      section === SECTION_KEYS.history
        ? this.state.history
            .filter(({text}) => text.toLocaleLowerCase().includes(query))
            .slice(0, 8)
        : this.state[section];
    if (!items.length) return null;
    const isHistory = section === SECTION_KEYS.history;
    const header = (
      <View style={styles.header}>
        <Text accessibilityRole="header" style={[styles.text, styles.sectionHeader]}>
          {SECTION_NAMES[section]}
        </Text>
        {isHistory && (
          <Pressable
            onPress={this.clearHistory}
            accessibilityRole="button"
            accessibilityLabel="清空搜索历史"
            style={styles.clear}
          >
            <Icon name={icons.WINDOW_CLOSE} color={themeColors.secondaryText} size={18} />
          </Pressable>
        )}
      </View>
    );
    return (
      <React.Fragment key={section}>
        {header}
        {items.map((item, index) => {
          const {name, transName, subName} = this.formatSuggestion(item, section);
          if (!name) return null;
          if ('text' in item)
            return (
              <Pressable
                key={index}
                accessibilityRole="button"
                onPress={() => this.props.onSuggest(item, section)}
                style={styles.row}
              >
                <Icon name="history" color={themeColors.secondaryText} size={18} />
                <Text style={[styles.text, styles.name]} numberOfLines={2}>
                  {name}
                </Text>
              </Pressable>
            );
          const key = `${section}:${item.api ?? ''}:${item.id ?? item.mid ?? index}:${index}`;
          if (section === SECTION_KEYS.songs)
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                style={styles.row}
                onPress={() => this.props.onSuggest(item, section)}
              >
                <Text style={[styles.text, styles.name]} numberOfLines={1}>
                  {name}
                </Text>
                {!!subName && (
                  <Text style={styles.songMeta} numberOfLines={1}>
                    {subName}
                  </Text>
                )}
              </Pressable>
            );
          const expanded = this.state.expanded === key;
          return (
            <View key={key}>
              <MediaRow
                title={transName ? `${name} · ${transName}` : name}
                subtitle={subName}
                artwork={item.artwork}
                round={section === SECTION_KEYS.artists}
                disclosure={
                  item.alternatives && {
                    label: locales.SEARCH_SOURCE_COUNT(item.alternatives.length),
                    expanded,
                  }
                }
                onPress={
                  item.alternatives
                    ? () => this.setState({expanded: expanded ? undefined : key})
                    : () => this.props.onSuggest(item, section)
                }
              />
              {expanded && item.alternatives && (
                <View style={styles.sources}>
                  {item.alternatives.map((option) => (
                    <Pressable
                      key={option.api}
                      accessibilityRole="button"
                      onPress={() => this.props.onSuggest(option, section)}
                      style={styles.source}
                    >
                      <Text style={styles.sourceLabel}>
                        {option.sourceName ??
                          (option.api === 'netEase' ? locales.NETEASE_MUSIC : locales.QQ_MUSIC)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </React.Fragment>
    );
  };

  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const styles = resolveStyles(themeColors);

    if (!this.props.focusing) return null;
    const query = this.props.query.trim();
    const onSubmit = this.props.onSubmit;
    return (
      <View style={styles.container}>
        <SpringScrollView keyboardShouldPersistTaps="handled" contentStyle={{paddingTop: 4}}>
          {!!query && onSubmit && (
            <Pressable
              accessibilityRole="button"
              onPress={() => onSubmit(query)}
              style={styles.row}
            >
              <Icon name={icons.MAGNIFY} color={themeColors.secondaryText} size={18} />
              <Text style={styles.name}>{locales.SEARCH_FOR(query)}</Text>
            </Pressable>
          )}
          {this.state.error && (
            <Text selectable style={styles.text}>
              {this.state.error.message}
            </Text>
          )}
          {SECTIONS.map(this.renderSection)}
        </SpringScrollView>
      </View>
    );
  }
}

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignSelf: 'center',
      width: '100%',
      paddingHorizontal: 20,
    },
    text: {fontSize: 14},
    sectionHeader: {fontSize: 16, fontWeight: '700'},
    header: {
      minHeight: 46,
      alignItems: 'center',
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    clear: {width: 48, height: 48, alignItems: 'center', justifyContent: 'center'},
    row: {minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 8},
    name: {fontSize: 16, flexShrink: 1, paddingVertical: 6},
    sources: {marginLeft: 58, flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 6},
    source: {
      minHeight: 48,
      justifyContent: 'center',
      borderRadius: 8,
      backgroundColor: themeColors.bar,
      paddingHorizontal: 12,
    },
    songMeta: {color: themeColors.secondaryText, fontSize: 13, flexShrink: 1},
    sourceLabel: {color: themeColors.text, fontSize: 13, fontWeight: '600'},
  }),
);
