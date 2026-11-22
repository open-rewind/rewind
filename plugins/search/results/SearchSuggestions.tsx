import React from 'react';
import {StyleSheet, TouchableNativeFeedback, View} from 'react-native';
import debounce from 'lodash/debounce';
import FadingEdge from '../../shared/rewind-ui/components/FadingEdge';
import {SpringScrollView} from '../../shared/rewind-ui/components/Scrolling';
import {Icon} from '../../shared/rewind-ui/components';
import Text from '../../shared/rewind-ui/components/Text';
import icons from '../../shared/rewind-ui/theme/icons';
import {storage} from '../../shared/rewind-ui/storage';
import keys from '../../shared/rewind-ui/storage/keys';
import {SECTIONS, SECTION_KEYS, SECTION_NAMES} from './sections';
import type {SectionKey} from './sections';
import type {Artist} from '../../shared/catalog-ui/services/track';
import type {SearchEntity} from '../../shared/catalog-ui/services/searchEntities';
import type {SearchHistoryEntry} from '../../shared/rewind-ui/storage/models';
export interface Suggestion extends SearchEntity {
  artists?: Artist[];
  name?: string;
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
  focusing: boolean;
  historyVersion?: number;
  onSuggest(item: SuggestionItem, section: SectionKey): void;
}
interface State {
  songs: Suggestion[];
  albums: Suggestion[];
  artists: Suggestion[];
  history: SearchHistoryEntry[];
  error: Error | null;
}

export default class SearchSuggestions extends React.PureComponent<SuggestionProps, State> {
  mounted = false;
  state: State = {songs: [], albums: [], artists: [], history: [], error: null};
  requestId = 0;
  historyRequest = 0;
  private request?: AbortController;
  fetchSuggestions = debounce(
    (query: string, source: SuggestionSource, request: number) =>
      this.loadSuggestions(query, source, request),
    100,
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
    this.setState({songs: [], albums: [], artists: [], error: null});
    const query = this.props.query.trim();
    if (this.props.focusing && query && this.props.source)
      this.fetchSuggestions(query, this.props.source, request);
  };

  loadSuggestions = async (query: string, source: SuggestionSource, request: number) => {
    const controller = (this.request = new AbortController());
    try {
      const data = await source.load(query, controller.signal);
      if (request === this.requestId) this.setState({...data, error: null});
    } catch (error) {
      if (request === this.requestId)
        this.setState({error: error instanceof Error ? error : new Error(String(error))});
    }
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
    if (!this.props.source?.details) return {name: item.name};
    if (section === SECTION_KEYS.songs)
      return {
        name: item.name,
        subName: item.artists?.[0]?.name ?? undefined,
        transName: item.transNames?.[0],
      };
    if (section === SECTION_KEYS.albums) return {name: item.name, subName: item.artist?.name};
    return {name: item.name, subName: item.alias?.[0]};
  }

  renderSection = (section: SectionKey) => {
    const items = this.state[section];
    if (!items.length) return null;
    const isHistory = section === SECTION_KEYS.history;
    const header = (
      <View style={styles.header}>
        <Text style={[styles.text, styles.sectionHeader]}>{SECTION_NAMES[section]}</Text>
        {isHistory && <Icon name={icons.WINDOW_CLOSE} color="#eee" size={20} />}
      </View>
    );
    return (
      <React.Fragment key={section}>
        {isHistory ? (
          <TouchableNativeFeedback onPress={this.clearHistory} accessibilityLabel="清空搜索历史">
            {header}
          </TouchableNativeFeedback>
        ) : (
          header
        )}
        {items.map((item, index) => {
          const {name, transName, subName} = this.formatSuggestion(item, section);
          return (
            <TouchableNativeFeedback
              key={index}
              onPress={() => this.props.onSuggest(item, section)}
            >
              <View style={styles.row}>
                <Text style={[styles.text, styles.name]}>
                  {name}
                  {transName ? '(' + transName + ')' : ''}
                </Text>
                {!!subName && <Text style={[styles.text, styles.fadeText]}>{subName}</Text>}
              </View>
            </TouchableNativeFeedback>
          );
        })}
      </React.Fragment>
    );
  };

  render() {
    if (!this.props.focusing) return null;
    return (
      <View style={styles.container}>
        <FadingEdge top={50}>
          <SpringScrollView contentStyle={{paddingTop: 20}}>
            {this.state.error && (
              <Text selectable style={styles.text}>
                {this.state.error.message}
              </Text>
            )}
            {SECTIONS.map(this.renderSection)}
          </SpringScrollView>
        </FadingEdge>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignSelf: 'center',
    width: '100%',
    paddingHorizontal: 20,
  },
  text: {fontSize: 14, padding: 5},
  sectionHeader: {borderRadius: 5, fontSize: 16, fontWeight: 'bold'},
  header: {flexDirection: 'row', alignItems: 'center'},
  row: {marginLeft: 10, flexDirection: 'row'},
  name: {fontSize: 16},
  fadeText: {opacity: 0.6},
});
