import React from 'react';
import {StyleSheet, TouchableNativeFeedback, View} from 'react-native';
import debounce from 'lodash/debounce';
import FadingEdge from '../../shared/rewind-ui/components/FadingEdge';
import {SpringScrollView} from '../../shared/rewind-ui/components/Scrolling';
import {Icon} from '../../shared/rewind-ui/components';
import Text from '../../shared/rewind-ui/components/Text';
import providers from '../../shared/catalog-ui/services/providers';
import icons from '../../shared/rewind-ui/theme/icons';
import {storage} from '../../shared/rewind-ui/storage';
import keys from '../../shared/rewind-ui/storage/keys';
import {Netease, QQMusic} from '../../shared/catalog-ui/services';
import {SECTIONS, SECTION_KEYS, SECTION_NAMES} from './sections';
import type {SectionKey} from './sections';
import type {Artist} from '../../shared/catalog-ui/services/track';
import type {SearchEntity} from '../../shared/catalog-ui/services/searchEntities';
import type {OnlineProvider} from '../../shared/catalog-ui/services/providers';
import type {SearchHistoryEntry} from '../../shared/rewind-ui/storage/models';
export interface Suggestion extends SearchEntity {
  artists?: Artist[];
  name?: string;
}
export type SuggestionItem = Suggestion | SearchHistoryEntry;
export interface SuggestionProps {
  query: string;
  api?: OnlineProvider;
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
  fetchSuggestions = debounce(
    (query: string, api: OnlineProvider, request: number) =>
      this.loadSuggestions(query, api, request),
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
      previous.api !== this.props.api ||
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
    this.fetchSuggestions.cancel();
  }

  updateQuery = () => {
    const request = ++this.requestId;
    this.fetchSuggestions.cancel();
    this.setState({songs: [], albums: [], artists: [], error: null});
    const query = this.props.query.trim();
    if (this.props.focusing && query && this.props.api)
      this.fetchSuggestions(query, this.props.api, request);
  };

  loadSuggestions = async (query: string, api: OnlineProvider, request: number) => {
    try {
      if (api === providers.netEase) {
        const response = await Netease.search_suggest(query);
        if (request !== this.requestId) return;
        if (response.code !== 200) throw new Error('搜索建议失败（' + response.code + '）');
        const data = response.result;
        if (!data) throw new Error('搜索建议响应缺少结果');
        this.setState({
          songs: data.songs || [],
          albums: data.albums || [],
          artists: data.artists || [],
          error: null,
        });
      } else {
        const response = await QQMusic.search_suggest(query);
        if (request !== this.requestId) return;
        if (response?.code !== 0) throw new Error('搜索建议失败（' + response?.code + '）');
        const data = response.data;
        if (!data) throw new Error('搜索建议响应缺少结果');
        this.setState({
          songs: data.song?.itemlist || [],
          albums: data.album?.itemlist || [],
          artists: data.singer?.itemlist || [],
          error: null,
        });
      }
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
    if (this.props.api === providers.qqMusic) return {name: item.name};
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
