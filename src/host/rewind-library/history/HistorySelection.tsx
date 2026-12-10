import SongRow from '../../shared/rewind-ui/features/tracks/SongRow';
import React from 'react';
import {Modal, SectionList, StyleSheet, TouchableOpacity, View} from 'react-native';
import type {StyleProp, ViewStyle} from 'react-native';
import Text from '../../shared/rewind-ui/components/Text';
import FadingEdge from '../../shared/rewind-ui/components/FadingEdge';
import {Background, HeaderBar, Icon, Title} from '../../shared/rewind-ui/components';
import {SafeAreaView} from 'react-native-safe-area-context';
import {STATUS_BAR_HEIGHT} from '../../shared/rewind-ui/theme/constants';
import icons from '../../shared/rewind-ui/theme/icons';
import locales from '../../shared/rewind-ui/locales';
import {insertTracks} from '../../shared/rewind-ui/player/commands';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import {sectionStyle} from './sections';
import type {Provider} from '../../shared/catalog-ui/services/providers';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import {getTrackKey} from '../../shared/catalog-ui/services/trackFields';

export type ProviderTracks = Record<string, TrackFields[]>;
export type SelectedTracks = readonly TrackFields[];
type Props = {
  tracks: ProviderTracks;
  titles: Record<string, string>;
  isOpen: boolean;
  onClosed(): void;
  onDelete(tracks: SelectedTracks): void;
};
interface State {
  checkedList: ReadonlySet<string>;
  selectedAll: boolean;
}
const empty = (): ReadonlySet<string> => new Set();
export default class HistorySelection extends React.Component<Props, State> {
  state: State = {checkedList: empty(), selectedAll: false};
  list: SectionList<TrackFields, {api: string}> | null = null;
  get sections() {
    return Object.keys(this.props.tracks);
  }
  clean = () => this.setState({checkedList: empty(), selectedAll: false});
  onChecked = (index: number, api: Provider) =>
    this.setState((state) => {
      const checkedList = new Set(state.checkedList);
      const key = getTrackKey(this.props.tracks[api][index]);
      if (checkedList.has(key)) checkedList.delete(key);
      else checkedList.add(key);
      return {checkedList};
    });
  selectAll = () =>
    this.setState((state) => ({
      selectedAll: !state.selectedAll,
      checkedList: state.selectedAll
        ? empty()
        : new Set(
            Object.values(this.props.tracks).flatMap((tracks) =>
              tracks.map((track) => getTrackKey(track)),
            ),
          ),
    }));
  addToPlay = () => {
    const tracks = this.selectedTracks();
    if (tracks.length) {
      insertTracks({tracks});
      this.clean();
    }
  };
  onDelete = () => {
    this.props.onDelete(this.selectedTracks());
    this.clean();
  };
  onTop = () => this.list?.getScrollResponder()?.scrollTo({x: 0, y: 0});
  selectedTracks = () =>
    Object.values(this.props.tracks).flatMap((tracks) =>
      tracks.filter((track) => this.state.checkedList.has(getTrackKey(track))),
    );
  renderRow = ({
    section,
    index: row,
    item,
  }: {
    section: {api: string};
    index: number;
    item: TrackFields;
  }) => {
    const {api} = section;
    const info = extractFullInfo(item);
    return (
      <View>
        <SongRow
          song={info.song}
          singer={info.singer}
          album={info.album}
          index={row}
          isChecked={this.state.checkedList.has(getTrackKey(item))}
          onPress={() => this.onChecked(row, api)}
        />
      </View>
    );
  };
  render() {
    const {selectedAll} = this.state;
    const sections = this.sections;
    const count = this.selectedTracks().length;
    return (
      <Modal
        animationType="fade"
        visible={this.props.isOpen}
        onRequestClose={() => {
          this.clean();
          this.props.onClosed();
        }}
      >
        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.container}>
          <Background />
          <HeaderBar
            headerStyle={styles.header}
            title={`${count} ${locales.SELECTED}`}
            goBack={this.props.onClosed}
            onTop={this.onTop}
            backIcon={{name: icons.WINDOW_CLOSE}}
          />
          <FadingEdge top={30} bottom={30}>
            <SectionList
              ref={(list) => {
                this.list = list;
              }}
              sections={sections
                .filter((api) => this.props.tracks[api].length)
                .map((api) => ({key: api, api, data: this.props.tracks[api]}))}
              extraData={this.state.checkedList}
              keyExtractor={(track) => getTrackKey(track)}
              stickySectionHeadersEnabled={false}
              renderItem={this.renderRow}
              renderSectionHeader={({section}) => (
                <View style={sectionStyle.container}>
                  <Title style={sectionStyle.numbers}>
                    {this.props.tracks[section.api].length}
                  </Title>
                  <Title>{this.props.titles[section.api]}</Title>
                </View>
              )}
            />
          </FadingEdge>
          <View style={styles.buttons}>
            <Action text={locales.PLAY} name={icons.PLUS} onPress={this.addToPlay} />
            <Action
              text={selectedAll ? locales.CANCEL : locales.SELECT_ALL}
              name={selectedAll ? icons.CANCEL : icons.CHECK_ALL}
              onPress={this.selectAll}
            />
            <Action text={locales.DELETE} name={icons.DELETE} onPress={this.onDelete} />
          </View>
        </SafeAreaView>
      </Modal>
    );
  }
}
function Action({
  onPress,
  name,
  text,
  style,
}: {
  onPress(): void;
  name: string;
  text: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <TouchableOpacity onPress={onPress}>
      <View style={style}>
        <Icon name={name} />
        <Text>{text}</Text>
      </View>
    </TouchableOpacity>
  );
}
const styles = StyleSheet.create({
  container: {flex: 1, paddingTop: 40 + STATUS_BAR_HEIGHT},
  header: {position: 'absolute', top: 0, zIndex: 10},
  buttons: {
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
});
