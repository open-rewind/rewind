import * as ReactNative from 'react-native';
import * as constants from '../../../../shared/rewind-ui/theme/constants';
const d = ReactNative.StyleSheet.create({
  container: {
    flex: 1,
  },
  text: {
    fontSize: 15,
  },
  title: {
    padding: 5,
  },
  avatar: {
    marginLeft: 5,
    height: 60,
    width: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  person: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 16,
  },
  personAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: constants.COLORS.primaryAlpha10,
  },
  personImage: {
    ...ReactNative.StyleSheet.absoluteFill,
    width: 48,
    height: 48,
  },
  personName: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
  },
  itemStyle: {
    width: '100%',
    flexDirection: 'row',
    marginBottom: 10,
    alignItems: 'center',
    paddingVertical: 5,
  },
  osCon: {
    flex: 1,
    marginBottom: 10,
    padding: 5,
    height: 60,
  },
  lottieView: {
    height: 128,
    width: 128,
    marginBottom: -5,
  },
  lottieContainer: {
    flex: 1,
    alignItems: 'center',
    marginBottom: 20,
  },
  version: {
    fontWeight: 'bold',
  },
});
export default d;
