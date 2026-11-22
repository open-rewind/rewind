import * as React from 'react';
import {View} from 'react-native';
import {showTrackDetails} from '../shared/rewind-ui/modals/commands';
import {insertTracks, playTracks} from '../shared/rewind-ui/player/commands';
import SongRow from '../shared/rewind-ui/features/tracks/SongRow';
import type {Navigation} from '../shared/rewind-ui/navigation/types';
import type {TrackFields} from '../shared/catalog-ui/services/track';
import type {ProviderTracks, SelectedTracks} from './history/HistorySelection';
import {toast} from '../shared/rewind-ui/native/toast';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import {LargeList} from '../shared/rewind-ui/components/Scrolling';
import {PageContainer, Title} from '../shared/rewind-ui/components';
import {ITEM_HEIGHT} from '../shared/rewind-ui/theme/constants';
import icons from '../shared/rewind-ui/theme/icons';
import locales from '../shared/rewind-ui/locales';
import {extractFullInfo} from '../shared/catalog-ui/services/trackInfo';
import {fromTrack, sourceIds, toTrack} from '../shared/catalog-ui/services/cordisTracks';
import {getContext} from '../shared/rewind-ui/runtime';
import {sectionTitleMap, sectionStyle, SECTION_HEIGHT} from './history/sections';
import HistorySelection from './history/HistorySelection';
import type {Dispose, ListeningHistory} from '@openrewind/music';

export default class MusicHistory extends React.Component<
  {navigation: Pick<Navigation, 'goBack'>},
  {tracks: ProviderTracks; showModal: boolean; available: boolean}
> {
  state = {tracks: {} as ProviderTracks, showModal: false, available: false};
  list: LargeList<TrackFields> | null = null;
  unsubscribe?: Dispose;
  stopWatching?: Dispose;
  history?: ListeningHistory;
  bindHistory = () => {
    void this.unsubscribe?.();
    this.history = getContext().get('history');
    this.unsubscribe = this.history?.subscribe(this.refresh);
    if (this.history) this.refresh();
    else this.setState({tracks: {}, showModal: false, available: false});
  };
  refresh = () => {
    if (!this.history) return;
    const tracks: ProviderTracks = {};
    for (const entry of this.history.snapshot()) {
      const song = fromTrack(entry.track);
      const api = song.api!;
      (tracks[api] ??= []).push(song);
    }
    this.setState({tracks, available: true});
  };
  componentDidMount() {
    const stopWatching = getContext().on('internal/service', (name) => {
      if (name === 'history') this.bindHistory();
    });
    this.stopWatching = () => {
      stopWatching();
    };
    this.bindHistory();
  }
  componentWillUnmount() {
    void this.stopWatching?.();
    void this.unsubscribe?.();
    this.history = undefined;
  }
  get sections() {
    return Object.keys(this.state.tracks);
  }
  get titles() {
    return Object.fromEntries(
      this.sections.map((api) => [
        api,
        sectionTitleMap[api as keyof typeof sectionTitleMap] ??
          getContext().sources.get(sourceIds[api as keyof typeof sourceIds] ?? api)?.name ??
          api,
      ]),
    );
  }
  onPickDelete = (selected: SelectedTracks) => {
    if (!this.history) return;
    const refs = selected.map((track) => toTrack(track).ref);
    void this.history.remove(refs).catch((error) => toast('删除历史失败：' + errorMessage(error)));
  };
  renderRow = ({section, row}: {section: number; row: number}) => {
    const api = this.sections[section];
    const song = this.state.tracks[api][row];
    const info = extractFullInfo(song);
    return (
      <View>
        <SongRow
          song={info.song}
          singer={info.singer}
          album={info.album}
          alias={info.alias}
          index={row}
          songItem={song}
          isExist={!!song.localPath}
          onPress={() => playTracks({song, tracks: this.state.tracks[api], index: row, api})}
          detail={() => showTrackDetails({song, index: row, api})}
          addToQueue={() => insertTracks({tracks: [song], api})}
        />
      </View>
    );
  };
  render() {
    if (!this.state.available)
      return (
        <PageContainer title={locales.RECENT_PLAY} goBack={this.props.navigation.goBack}>
          <Title style={{padding: 20}}>最近播放不可用</Title>
        </PageContainer>
      );
    const sections = this.sections;
    const titles = this.titles;
    return (
      <PageContainer
        title={locales.RECENT_PLAY}
        goBack={this.props.navigation.goBack}
        rightIcon={{
          name: icons.CHECKBOX_MULTIPLE_MARKED_CIRCLE_OUTLINE,
          onPress: () => this.setState({showModal: true}),
        }}
        onTop={() => this.list?.scrollTo({x: 0, y: 0})}
      >
        <LargeList
          ref={(list) => {
            this.list = list;
          }}
          data={sections.map((api) => ({items: this.state.tracks[api]}))}
          heightForIndexPath={() => ITEM_HEIGHT}
          heightForSection={() => SECTION_HEIGHT}
          renderIndexPath={this.renderRow}
          renderSection={(index) => (
            <View style={sectionStyle.container}>
              <Title style={sectionStyle.numbers}>
                {this.state.tracks[sections[index]].length}
              </Title>
              <Title>{titles[sections[index]]}</Title>
            </View>
          )}
        />
        <HistorySelection
          tracks={this.state.tracks}
          titles={titles}
          isOpen={this.state.showModal}
          onClosed={() => this.setState({showModal: false})}
          onDelete={this.onPickDelete}
        />
      </PageContainer>
    );
  }
}
