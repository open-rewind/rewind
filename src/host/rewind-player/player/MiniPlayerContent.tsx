import Pager from '../../shared/rewind-ui/components/Pager';
import * as React from 'react';
import * as ReactNative from 'react-native';
import TouchableScale from '../../shared/rewind-ui/components/TouchableScale';
import * as components from '../../shared/rewind-ui/components/index';
import icons from '../../shared/rewind-ui/theme/icons';
import * as utils from '../../shared/rewind-ui/utils/index';
import * as types from '../../shared/rewind-ui/utils/types';
import * as trackInfo from '../../shared/catalog-ui/services/trackInfo';
import * as playOrder from './playOrder';
import TrackTitle from './TrackTitle';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import type {PlayMode} from '../../shared/rewind-ui/player/types';
import type {
  PagerViewOnPageSelectedEvent,
  PageScrollStateChangedNativeEventData,
} from 'react-native-pager-view';
interface Props {
  playerOpen(): void;
  togglePlay(): void;
  prev(): void;
  next(): void;
  index: number;
  data: readonly TrackFields[];
  unknown: boolean;
  playMode: PlayMode;
  isRound: boolean;
  currentMiniLyric?: string | false;
  randomArray: readonly number[];
  coverStyle?: ReactNative.StyleProp<ReactNative.ViewStyle>;
}
const m = 50;
const height = 60;
class MiniPlayerContent extends React.PureComponent<Props> {
  pager: React.ComponentRef<typeof Pager> | null = null;
  scrollState: PageScrollStateChangedNativeEventData['pageScrollState'] = 'idle';
  triggerImage = false;
  onTouchEnd = () => {
    if (this.scrollState === 'idle' && this.triggerImage === false) {
      this.props.playerOpen();
    }
  };
  onImage = () => {
    this.triggerImage = true;
    this.props.togglePlay();
    types.debounce(() => {
      this.triggerImage = false;
    }, 99)();
  };
  renderCovers = () => {
    return [0, 1, 2].map((e) => this.renderItem(e));
  };
  onPageScrollStateChanged = (e: PageScrollStateChangedNativeEventData['pageScrollState']) => {
    this.scrollState = e;
  };
  onPageSelected = (e: PagerViewOnPageSelectedEvent) => {
    const position = e.nativeEvent.position;
    if (position !== 1) {
      const r = this.props;
      const {prev, next} = r;
      if (position === 0) {
        prev();
      } else {
        next();
      }
      this.pager!.setPageWithoutAnimation(1);
    }
  };
  renderItem = (e: number) => {
    const props = this.props;
    const {index, data, unknown, playMode, isRound, currentMiniLyric, randomArray} = props;
    const v = playOrder.getNextPlayIndexByPagerPos({
      pos: e,
      playMode,
      playingIndex: index,
      len: data.length,
      randomArray,
    });
    const P: Partial<ReturnType<typeof trackInfo.extractFullInfo>> =
      unknown && e === 2
        ? {
            song: '？？？',
          }
        : trackInfo.extractFullInfo(data[v]);
    return (
      <ReactNative.View
        key={e}
        style={{
          height,
          flexDirection: 'row',
          alignItems: 'center',
          paddingLeft: 10,
        }}
      >
        <ReactNative.View
          style={[
            this.props.coverStyle,
            {
              height: m,
              width: m,
            },
          ]}
        >
          {unknown && e === 2 ? (
            <ReactNative.View
              style={{
                width: '95%',
                height: '95%',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <components.Icon name={icons.CROSSHAIRS_QUESTION} color={'#fff'} />
            </ReactNative.View>
          ) : (
            <TouchableScale
              activeScale={0.95}
              onPress={this.onImage}
              style={{
                height: '100%',
                width: '100%',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {P.img ? (
                <ReactNative.Image
                  style={[
                    {
                      width: '90%',
                      height: '90%',
                      borderRadius: 5,
                    },
                    isRound && {
                      width: '95%',
                      height: '95%',
                      borderRadius: 25,
                    },
                  ]}
                  source={{
                    uri: P.img,
                  }}
                />
              ) : (
                <ReactNative.View
                  style={{
                    width: '90%',
                    height: '90%',
                    borderRadius: isRound ? 25 : 5,
                    backgroundColor: '#252d26',
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <components.Icon name="music-note" size={21} color="#a8b8a6" />
                </ReactNative.View>
              )}
            </TouchableScale>
          )}
        </ReactNative.View>
        <TrackTitle
          viewStyle={{
            marginLeft: 7,
            flex: 1,
          }}
          titleStyle={{
            fontSize: 14,
            fontWeight: 'bold',
          }}
          authorStyle={{
            fontSize: 12,
          }}
          title={P.song}
          subtitle={e === 1 && currentMiniLyric ? currentMiniLyric : utils.parseArtist(P.singer)}
          numberOfLines={1}
          alias={P.alias}
        />
      </ReactNative.View>
    );
  };
  render() {
    const track = this.props.data[this.props.index];
    const title = track ? trackInfo.extractFullInfo(track).song : undefined;
    return (
      <Pager
        accessible
        accessibilityRole="button"
        accessibilityLabel={title ? `展开播放器，${title}` : '展开播放器'}
        accessibilityActions={[{name: 'activate'}]}
        onAccessibilityAction={({nativeEvent}) => {
          if (nativeEvent.actionName === 'activate') this.props.playerOpen();
        }}
        ref={(t) => {
          this.pager = t;
        }}
        onPageSelected={this.onPageSelected}
        initialPage={1}
        style={{
          flex: 1,
          width: '100%',
          height,
        }}
        onPageScrollStateChanged={this.onPageScrollStateChanged}
        onTouchEnd={this.onTouchEnd}
      >
        {this.renderCovers()}
      </Pager>
    );
  }
}
export default MiniPlayerContent;
