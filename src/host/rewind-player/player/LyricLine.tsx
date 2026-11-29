import Text from '../../shared/rewind-ui/components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import LyricDataSource from './LyricDataSource';
import VirtualLyricList from './VirtualLyricList';
import type {LyricRow} from '../../shared/rewind-ui/utils/parseLyric';
import type {PlayState} from '../../shared/rewind-ui/player/types';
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
  viewStyle?: ReactNative.StyleProp<ReactNative.ViewStyle>;
  playState: PlayState;
  showTool: boolean;
  lrcText?: string | null;
}
class LyricLine extends React.PureComponent<LyricLineProps, {index: number | null}> {
  _list: VirtualLyricList<LyricRow> | null = null;
  private dataSource?: LyricDataSource<LyricRow>;
  timer?: ReturnType<typeof setTimeout>;
  dragged = false;
  state: {index: number | null} = {
    index: null,
  };
  private locate = (force: boolean) => {
    const {currentTime, lyric, getIndex, playState} = this.props;
    const index = lyric?.length ? getIndex(lyric, currentTime) : null;
    const changed = index !== this.state.index;
    if (changed) this.setState({index});
    if ((force || changed) && index !== null && !this.dragged)
      this._list?.scrollToIndex({index, animated: !force && playState === 'playing'});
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
  };
  scrollEndDrag = () => {
    this.timer = setTimeout(() => {
      this.dragged = false;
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
      lyric: !a && this.renderTxt(item.txt),
      trans: l && this.renderTxt(l.txt),
      onPress: seconds == null ? undefined : () => this.seekTo(seconds),
      fontSize: this.props.fontSize,
    });
  };
  seekTo = (seconds: number) => {
    const t = seconds - 0.5;
    this.props.seekTo(t);
    this.dragged = false;
  };
  renderTxt = function (e: string) {
    return e
      .replace(/&apos;/gm, "'")
      .replace(/\/\//g, '')
      .replace(/&quot;/g, '"')
      .replace(/\[.+\]/gi, '');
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
          <VirtualLyricList
            style={{
              flex: 1,
              width: '80%',
              height: '100%',
            }}
            dataSource={this.dataSource}
            renderItem={this._renderItem}
            ref={(t) => {
              this._list = t;
            }}
            showVerticalScrollBar={false}
            fadingEdgeLength={128}
            isScrollOverMode={false}
            ListHeaderComponent={this.emptyComp}
            ListFooterComponent={this.emptyComp}
            onScrollBeginDrag={this.scrollDragBegin}
            onScrollEndDrag={this.scrollEndDrag}
          />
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
  lyric?: string | false;
  trans?: string | null;
  highlight: boolean;
  onPress?: () => void;
  style?: ReactNative.StyleProp<ReactNative.ViewStyle>;
  fontSize: number;
}
class LyricLineScreen extends React.PureComponent<LineProps> {
  render() {
    const {lyric = '', trans = '', highlight, onPress, style, fontSize} = this.props;
    return (
      <ReactNative.TouchableOpacity
        onPress={onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        activeOpacity={0.6}
        accessibilityState={{selected: highlight}}
      >
        <ReactNative.View style={[h.textCon, style]}>
          <Text
            style={[
              h.text,
              {
                opacity: highlight ? 1 : 0.6,
                fontWeight: highlight ? '600' : '400',
                fontSize,
              },
              trans && {
                fontSize: fontSize - 2,
              },
            ]}
          >
            {trans && (
              <Text
                style={[
                  h.text,
                  {
                    opacity: 1,
                    fontSize,
                  },
                ]}
              >{`${trans}
`}</Text>
            )}
            {lyric}
          </Text>
        </ReactNative.View>
      </ReactNative.TouchableOpacity>
    );
  }
}
const h = ReactNative.StyleSheet.create({
  container: {
    height: '100%',
    width: '100%',
    alignItems: 'center',
  },
  textCon: {
    width: '100%',
    justifyContent: 'center',
    alignContent: 'center',
    padding: 10,
    paddingVertical: 20,
  },
  text: {
    fontSize: 15,
    opacity: 0.6,
    textAlign: 'center',
  },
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
