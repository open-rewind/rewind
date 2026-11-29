import * as ReactNative from 'react-native';
import * as constants from '../../shared/rewind-ui/theme/constants';
import dimensions from '../../shared/rewind-ui/native/dimensions';
export const SOFT_MENU_HEIGHT = dimensions.get('SOFT_MENU_BAR_HEIGHT');
export const BOTTOM_BAR_HEIGHT = 60;
const d = ReactNative.StyleSheet.create({
  container: {
    height: 60,
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#000000',
    elevation: 10,
  },
  fullscreen: {flex: 1, backgroundColor: '#000'},
  text: {
    color: '#fff',
  },
  footer: {
    position: 'absolute',
    bottom: 24,
    left: 0,
    right: 0,
    justifyContent: 'center',
  },
  softKeyFooterHeight: {
    bottom: 20,
  },
  progressBar: {
    height: 30,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 10,
    width: constants.DEVICE_WIDTH,
    position: 'absolute',
    top: constants.DEVICE_WIDTH,
  },
  toolBar: {
    alignSelf: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    width: constants.DEVICE_WIDTH,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  lyric: {
    position: 'absolute',
    bottom: 220,
    top: 0,
    alignItems: 'center',
    width: constants.DEVICE_WIDTH,
  },
  songTitleCon: {
    position: 'absolute',
    width: constants.DEVICE_WIDTH,
    top: 4,
    justifyContent: 'center',
    paddingLeft: 45,
    paddingRight: 140,
  },
  songTitle: {
    fontWeight: 'bold',
    fontSize: 16,
  },
  songAuthor: {
    opacity: 0.8,
  },
  topBtn: {
    position: 'absolute',
    top: 0,
    height: 48,
    width: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  totalTool: {
    position: 'absolute',
    bottom: 185,
    height: 50,
    width: '100%',
  },
  sliderHide: {
    top: null,
    bottom: 0,
  },
  toolHide: {
    bottom: 0,
    paddingBottom: 30,
  },
  blankLyric: {
    position: 'absolute',
    bottom: 30,
    alignSelf: 'center',
    opacity: 1,
    alignItems: 'center',
  },
  roundStyle: {
    opacity: 0.8,
    top: null,
  },
  vertical: {
    position: 'absolute',
    height: constants.DEVICE_HEIGHT - constants.DEVICE_WIDTH,
    bottom: 0,
    left: 0,
    width: 0.15 * constants.DEVICE_WIDTH,
    backgroundColor: 'rgba(255,255,255,0)',
  },
});
export default d;
