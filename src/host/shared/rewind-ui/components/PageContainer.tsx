import {themedStyles, useDisplayColors} from '../theme/useDisplayColors';
import 'react';
import * as ReactNative from 'react-native';
import Background from './Background';
import HeaderBar from './HeaderBar';
import type {HeaderBarProps} from './HeaderBar';
import Text from './Text';
type Props = React.PropsWithChildren<
  HeaderBarProps & {style?: ReactNative.StyleProp<ReactNative.ViewStyle>; largeTitle?: boolean}
>;
const FComponent = function ({
  style,
  children,
  blur,
  headerBlur,
  bold = true,
  largeTitle,
  title,
  onTop,
  headerStyle,
  ...rest
}: Props) {
  const themeColors = useDisplayColors();
  const styles = resolveStyles(themeColors);

  return (
    <ReactNative.View style={[styles.page, style]}>
      <Background blur={blur} />
      <HeaderBar
        bold={bold}
        headerBlur={headerBlur}
        title={largeTitle ? undefined : title}
        onTop={largeTitle ? undefined : onTop}
        headerStyle={[largeTitle && styles.borderless, headerStyle]}
        {...rest}
      />
      {largeTitle && title && (
        <Text accessibilityRole="header" onPress={onTop} style={styles.title}>
          {title}
        </Text>
      )}
      {children}
    </ReactNative.View>
  );
};
const resolveStyles = themedStyles((themeColors) =>
  ReactNative.StyleSheet.create({
    page: {flex: 1},
    borderless: {borderBottomWidth: 0},
    title: {
      paddingHorizontal: 20,
      paddingTop: 4,
      paddingBottom: 12,
      color: themeColors.text,
      fontSize: 30,
      fontWeight: '700',
    },
  }),
);
export default FComponent;
