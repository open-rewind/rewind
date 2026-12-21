import Text from '../../shared/rewind-ui/components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import LyricDataSource from './LyricDataSource';
import VirtualLyricList from './VirtualLyricList';
import type {LyricRow} from '../../shared/rewind-ui/utils/parseLyric';
import type {PlayState} from '../../shared/rewind-ui/player/types';
import {currentWordIndex, lyricText} from './lyricPosition';
import {shareableLine} from './lyricSelection';

const WordPosition = React.createContext(0);

function TimedText({row, highContrast}: {row: LyricRow; highContrast?: boolean}) {
  const positionMs = React.useContext(WordPosition);
  const words = row.words!;
  const current = currentWordIndex(words, positionMs);
  return words.map(({text}, index) => (
    <ReactNative.Text
      key={index}
      style={{
        color: index <= current ? '#fff' : highContrast ? '#ffffffcc' : '#ffffff75',
        textDecorationLine: highContrast && index === current ? 'underline' : 'none',
      }}
    >
      {text}
    </ReactNative.Text>
  ));
}
export interface LyricLineProps {
  lyric: LyricRow[] | null;
  currentTime: number;
  getIndex(lines: readonly LyricRow[], seconds: number): number | null;
  showTrans: boolean;
  hasTrans: boolean;
  changeShowTrans(): void;
  changeFontSize(size: number): void;
  fontSize: number;
  seekTo(seconds: number): void;
  onTap(): void;
  shareLyric?(index: number): void;
  viewStyle?: ReactNative.StyleProp<ReactNative.ViewStyle>;
  playState: PlayState;
  highContrast?: boolean;
  reducedMotion?: boolean;
}
class LyricLine extends React.PureComponent<LyricLineProps, {index: number | null}> {
  _list: VirtualLyricList<LyricRow> | null = null;
  private setList = (list: VirtualLyricList<LyricRow> | null) => {
    this._list = list;
  };
  private dataSource?: LyricDataSource<LyricRow>;
  timer?: ReturnType<typeof setTimeout>;
  dragged = false;
  state: {index: number | null} = {
    index: this.props.lyric?.length
      ? this.props.getIndex(this.props.lyric, this.props.currentTime)
      : null,
  };
  private locate = (force: boolean) => {
    const {currentTime, lyric, getIndex, playState} = this.props;
    const index = lyric?.length ? getIndex(lyric, currentTime) : null;
    const changed = index !== this.state.index;
    if (changed) this.setState({index});
    if ((force || changed) && index !== null && !this.dragged)
      this._list?.scrollToIndex({
        index,
        animated: !force && !this.props.reducedMotion && playState === 'playing',
      });
  };
  getTrans = (e: LyricRow) => {
    if (this.props.showTrans === false) {
      return null;
    }
    return e.trans;
  };
  scrollDragBegin = () => {
    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.dragged = true;
    this.forceUpdate();
  };
  scrollEndDrag = () => {
    this.timer = setTimeout(() => {
      this.dragged = false;
      this.locate(true);
      this.forceUpdate();
    }, 2000);
  };
  emptyComp = function () {
    return <ReactNative.View style={h.space} />;
  };
  _renderItem = ({item, index}: {item: LyricRow; index: number}) => {
    const l = this.getTrans(item);
    const a = !this.props.showTrans && item.txt.match('翻译贡献者');
    const seconds = item.total;
    return React.createElement(LyricLineScreen, {
      highlight: this.state.index === index,
      distance: this.dragged || this.state.index == null ? 0 : Math.abs(this.state.index - index),
      highContrast: this.props.highContrast,
      lyric: !a && (seconds == null ? item.txt : lyricText(item.txt)),
      row: item,
      trans: l && lyricText(l.txt),
      onPress: seconds == null ? undefined : () => this.seekTo(seconds),
      onLongPress:
        this.props.shareLyric && shareableLine(item)
          ? () => this.props.shareLyric?.(index)
          : undefined,
      fontSize: this.props.fontSize,
    });
  };
  seekTo = (seconds: number) => {
    this.dragged = false;
    this.props.seekTo(seconds);
  };
  componentDidMount() {
    this.locate(true);
  }
  componentDidUpdate(previous: LyricLineProps) {
    const lyricsChanged = previous.lyric !== this.props.lyric;
    if (lyricsChanged) this.dragged = false;
    if (lyricsChanged || previous.currentTime !== this.props.currentTime)
      this.locate(lyricsChanged);
  }
  componentWillUnmount() {
    if (this.timer) clearTimeout(this.timer);
  }
  render() {
    const lyric = this.props.lyric;
    if (lyric && this.dataSource?.data !== lyric)
      this.dataSource = new LyricDataSource(lyric, (_, index) => String(index));
    return (
      <ReactNative.View style={[h.container, this.props.viewStyle]}>
        <ReactNative.View
          style={[ReactNative.StyleSheet.absoluteFill, h.overlay]}
          onTouchStart={this.props.onTap}
        />
        {lyric?.length && this.dataSource ? (
          <WordPosition.Provider value={Math.round(this.props.currentTime * 1000)}>
            <VirtualLyricList
              style={h.list}
              dataSource={this.dataSource}
              renderItem={this._renderItem}
              extraData={`${this.state.index}/${this.props.fontSize}/${this.props.showTrans}/${this.props.highContrast}/${this.dragged}`}
              ref={this.setList}
              showVerticalScrollBar={false}
              fadingEdgeLength={128}
              isScrollOverMode={false}
              ListHeaderComponent={this.emptyComp}
              ListFooterComponent={this.emptyComp}
              onScrollBeginDrag={this.scrollDragBegin}
              onScrollEndDrag={this.scrollEndDrag}
            />
          </WordPosition.Provider>
        ) : (
          <ReactNative.View
            style={h.empty}
            onTouchStart={() => {
              return this.props.onTap();
            }}
          >
            <Text style={h.text}>暂无歌词</Text>
          </ReactNative.View>
        )}
      </ReactNative.View>
    );
  }
}
interface LineProps {
  row: LyricRow;
  lyric?: string | false;
  trans?: string | null;
  highlight: boolean;
  distance: number;
  highContrast?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  style?: ReactNative.StyleProp<ReactNative.ViewStyle>;
  fontSize: number;
}
class LyricLineScreen extends React.PureComponent<LineProps> {
  private text(row: LyricRow, value: React.ReactNode) {
    return this.props.highlight && row.words?.length && row.txt === value ? (
      <TimedText row={row} highContrast={this.props.highContrast} />
    ) : (
      value
    );
  }
  render() {
    const {
      row,
      lyric = '',
      trans = '',
      highlight,
      onPress,
      style,
      fontSize,
      distance,
      highContrast,
    } = this.props;
    const opacity = highlight || highContrast || row.total == null ? 1 : distance < 2 ? 0.72 : 0.42;
    const secondary = {fontSize: Math.max(1, fontSize - 3), textAlign: row.alignment};
    return (
      <ReactNative.Pressable
        collapsable={false}
        onPress={onPress}
        onLongPress={this.props.onLongPress}
        accessibilityRole={onPress ? 'button' : undefined}
        style={({pressed}) => [h.textCon, {opacity: pressed ? opacity * 0.6 : opacity}, style]}
        accessibilityState={{selected: highlight}}
      >
        <Text
          textBreakStrategy="balanced"
          style={[
            h.text,
            {
              color: '#fff',
              textAlign: row.alignment ?? 'left',
              fontWeight: highlight ? '800' : '600',
              textDecorationLine:
                highlight && highContrast && !row.words?.length ? 'underline' : 'none',
              fontSize: highlight ? fontSize + 1 : fontSize,
              textShadowColor: '#ffffff35',
              textShadowRadius: !highContrast && distance > 2 ? 2 : 0,
            },
          ]}
        >
          {this.text(row, lyric)}
        </Text>
        {row.background?.map((voice, index) => (
          <Text key={index} style={[h.translation, secondary]}>
            {this.text(voice, voice.txt)}
          </Text>
        ))}
        {!!row.romanization && <Text style={[h.translation, secondary]}>{row.romanization}</Text>}
        {!!trans && row.trans && (
          <Text style={[h.translation, secondary]}>{this.text(row.trans, trans)}</Text>
        )}
      </ReactNative.Pressable>
    );
  }
}
const h = ReactNative.StyleSheet.create({
  list: {flex: 1, width: '100%', height: '100%'},
  container: {
    height: '100%',
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  textCon: {
    width: '100%',
    justifyContent: 'center',
    minHeight: 48,
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderRadius: 8,
  },
  text: {textAlign: 'left', color: '#fff'},
  translation: {color: '#e8e5e9'},
  empty: {
    flex: 1,
    justifyContent: 'center',
    width: '100%',
  },
  space: {
    height: 180,
  },
  overlay: {
    backgroundColor: 'transparent',
  },
});
export default LyricLine;
