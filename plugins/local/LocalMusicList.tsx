import SongRow from '../../src/host/shared/rewind-ui/features/tracks/SongRow';
import * as React from 'react';
import * as reactNativeSpringScrollview from '../../src/host/shared/rewind-ui/components/Scrolling';
import Spinkit from '../../src/host/shared/rewind-ui/components/Spinkit';
import type {MediaTrack} from './LocalMusic';
type Track = MediaTrack & {filename?: string; artist?: string};
interface Props {
  data?: Track[];
  nosinger?: boolean;
  playMusic(item: Track, index: number): void;
  addToQueue(item: Track): void;
  onDetail(item: Track): void;
}
class LocalMusicList extends React.Component<Props> {
  _scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  onTop = () => {
    this._scrollView?.scrollToBegin();
  };
  formatAudioName = function (e: string) {
    return e.replace(/\.mp3/, '');
  };
  _renderItem = ({item, index}: {item: Track; index: number}) => {
    return (
      <SongRow
        key={item.id}
        song={this.formatAudioName((item.filename || item.title || item.album || item.artist)!)}
        singer={this.props.nosinger !== true ? item.singer || item.artist : undefined}
        onPress={() => {
          return this.props.playMusic(item, index);
        }}
        index={index}
        addToQueue={() => {
          return this.props.addToQueue(item);
        }}
        detail={() => {
          return this.props.onDetail(item);
        }}
      />
    );
  };
  render() {
    const data = this.props.data;
    if (data) {
      return (
        <reactNativeSpringScrollview.SpringScrollView
          ref={(r) => {
            this._scrollView = r;
          }}
        >
          {data.map((item, index) =>
            this._renderItem({
              item,
              index,
            }),
          )}
        </reactNativeSpringScrollview.SpringScrollView>
      );
    }
    return <Spinkit />;
  }
}
export default LocalMusicList;
