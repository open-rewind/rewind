import * as ReactNative from 'react-native';
import * as constants from '../../rewind-ui/theme/constants';
const a = ReactNative.StyleSheet.create({
  container: {
    flex: 1,
  },
  followButton: {
    minHeight: 48,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 8,
    marginTop: 8,
    borderRadius: 12,
    backgroundColor: constants.palette.surface,
  },
  header: {
    position: 'absolute',
    top: 0,
    paddingRight: 20,
  },
  spin: {
    height: '100%',
  },
  btnCon: {
    width: 100,
  },
  strong: {
    opacity: 1,
    fontWeight: 'bold',
  },
  dotContainer: {
    flexDirection: 'row',
    position: 'absolute',
    bottom: -12,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: constants.COLORS.primary,
    margin: 3,
  },
});
export default a;
