import Text from './Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import {useDisplayColors} from '../theme/useDisplayColors';
import icons from '../theme/icons';
import locales from '../locales/index';
import * as components from './index';
import Input from './Input';
import type {IconProps} from './Icon';
type HeaderIcon = Pick<IconProps, 'name' | 'size' | 'color' | 'accessibilityLabel'> & {
  onPress?: () => void;
};
export interface HeaderBarProps {
  title?: React.ReactNode;
  bold?: boolean;
  onTop?: () => void;
  fontColor?: ReactNative.ColorValue;
  onSubmitEditing?: ReactNative.TextInputProps['onSubmitEditing'];
  onChangeText?: (text: string) => void;
  searchText?: string;
  forceShowTextInput?: boolean;
  rightIcon?: HeaderIcon | HeaderIcon[] | (() => React.ReactNode);
  opacity?:
    | number
    | ReactNative.Animated.Value
    | ReactNative.Animated.AnimatedInterpolation<number>;
  goBack?: () => void;
  blur?: boolean;
  headerBlur?: boolean;
  headerStyle?: React.ComponentProps<typeof ReactNative.Animated.View>['style'];
  toolStyle?: ReactNative.StyleProp<ReactNative.ViewStyle>;
  textInput?: boolean;
  backIcon?: Pick<IconProps, 'name'>;
  iconColor?: ReactNative.ColorValue;
  disabledTextInputBtn?: boolean;
}
class HeaderBar extends React.PureComponent<
  HeaderBarProps & {borderColor: string},
  {showTextInput: boolean; hideStatusBar: boolean; actionsWidth: number}
> {
  static contextType = SafeAreaInsetsContext;
  context: React.ContextType<typeof SafeAreaInsetsContext> = null;
  state = {
    showTextInput: false,
    hideStatusBar: false,
    actionsWidth: 0,
  };
  titleOrTextInput = () => {
    const showTextInput = this.state.showTextInput;
    const props = this.props;
    const {bold, onTop, fontColor, title, onSubmitEditing, onChangeText, searchText} = props;
    if (props.forceShowTextInput || showTextInput === true) {
      return (
        <ReactNative.View
          style={{
            flex: 1,
            marginBottom: -2,
          }}
        >
          <Input
            autoFocus={true}
            accessibilityLabel={locales.SEARCH}
            style={b.textInput}
            placeholder={locales.SEARCH}
            onChangeText={function (e) {
              return onChangeText!(e);
            }}
            onSubmitEditing={onSubmitEditing}
            value={searchText}
          />
        </ReactNative.View>
      );
    }
    return (
      <ReactNative.TouchableOpacity style={b.titleButton} disabled={!onTop} onPress={this._onTop}>
        <ReactNative.View
          style={{
            flex: 1,
            justifyContent: 'center',
          }}
        >
          <Text
            numberOfLines={1}
            style={[
              b.text,
              {
                paddingLeft: 5,
                paddingRight: 5,
              },
              fontColor
                ? {
                    color: fontColor,
                  }
                : undefined,
              bold && b.bold,
            ]}
          >
            {title}
          </Text>
        </ReactNative.View>
      </ReactNative.TouchableOpacity>
    );
  };
  renderRightIcon = () => {
    const rightIcon = this.props.rightIcon;
    if (rightIcon) {
      if (typeof rightIcon === 'function') {
        return (
          <ReactNative.View
            style={[b.actions, {top: this.context?.top ?? 0}]}
            onLayout={({nativeEvent}) => this.setState({actionsWidth: nativeEvent.layout.width})}
          >
            {rightIcon()}
          </ReactNative.View>
        );
      }
      if (Array.isArray(rightIcon)) {
        return (
          <ReactNative.View
            style={[
              {
                right: 10,
                top: this.context?.top ?? 0,
                position: 'absolute',
                justifyContent: 'center',
                alignItems: 'center',
                flexDirection: 'row',
              },
            ]}
          >
            {rightIcon.map((e, key) =>
              React.createElement(h, {
                key,
                onPress: () => {
                  return this.onRightIcon(e);
                },
                size: e.size,
                name: e.name,
                color: e.color,
                accessibilityLabel: e.accessibilityLabel,
              }),
            )}
          </ReactNative.View>
        );
      }
      return (
        <ReactNative.View style={[b.rightIcon, {top: this.context?.top ?? 0}]}>
          {React.createElement(h, {
            onPress: function () {
              return rightIcon.onPress!();
            },
            size: rightIcon.size,
            name: rightIcon.name,
            color: rightIcon.color,
            accessibilityLabel: rightIcon.accessibilityLabel,
          })}
        </ReactNative.View>
      );
    }
    return null;
  };
  _onTop = () => {
    this.props.onTop?.();
  };
  onRightIcon = (e: HeaderIcon) => {
    if (e.name === 'magnify') {
      this.switchTextInput();
    } else if (e.onPress) {
      e.onPress();
    }
  };
  textInputBtn = () => {
    return (
      <ReactNative.View style={[b.rightIcon, {top: this.context?.top ?? 0}]}>
        {React.createElement(h, {
          onPress: this.switchTextInput,
          name: icons.MAGNIFY,
          accessibilityLabel: locales.SEARCH,
        })}
      </ReactNative.View>
    );
  };
  switchTextInput = () => {
    this.setState({
      showTextInput: !this.state.showTextInput,
    });
  };
  render() {
    const props = this.props;
    const {
      opacity,
      goBack,
      blur,
      rightIcon,
      headerStyle,
      toolStyle,
      textInput,
      backIcon,
      iconColor,
      disabledTextInputBtn,
    } = props;
    const top = this.context?.top ?? 0;
    const border = {borderBottomColor: props.borderColor};
    const trailingWidth = Array.isArray(rightIcon)
      ? rightIcon.length * 48
      : typeof rightIcon === 'function'
        ? this.state.actionsWidth
        : 48;
    return (
      <ReactNative.Animated.View
        style={[b.container, {height: 40 + top}, b.borderline, border, headerStyle]}
      >
        {blur && (
          <ReactNative.Animated.View
            pointerEvents="none"
            style={[
              {
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                opacity,
                overflow: 'hidden',
              },
              b.borderline,
              border,
            ]}
          >
            <components.Background blur={true} />
          </ReactNative.Animated.View>
        )}
        <ReactNative.View
          style={[
            b.tool,
            {top},
            toolStyle,
            (textInput || rightIcon) && {
              paddingRight: trailingWidth + 16,
            },
          ]}
        >
          {React.createElement(h, {
            onPress: goBack,
            name: backIcon?.name || icons.ARROW_LEFT,
            color: iconColor,
            accessibilityLabel: locales.GO_BACK,
          })}
          {this.titleOrTextInput()}
        </ReactNative.View>
        {this.renderRightIcon()}
        {textInput === true && !disabledTextInputBtn && this.textInputBtn()}
      </ReactNative.Animated.View>
    );
  }
}
const h = function ({onPress, name, size, accessibilityLabel, color}: HeaderIcon) {
  return (
    <components.TouchableBorderless
      style={b.padding}
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel}
    >
      <components.Icon style={b.iconStyle} name={name} size={size} color={color} />
    </components.TouchableBorderless>
  );
};
const b = ReactNative.StyleSheet.create({
  container: {
    width: '100%',
  },
  borderline: {
    borderBottomWidth: ReactNative.StyleSheet.hairlineWidth,
  },
  padding: {
    padding: 6,
  },
  tool: {
    position: 'absolute',
    alignItems: 'center',
    flexDirection: 'row',
    height: 40,
    paddingHorizontal: 10,
    width: '100%',
  },
  textInput: {
    flex: 1,
    fontSize: 16,
    paddingHorizontal: 5,
  },
  text: {
    fontSize: 17,
  },
  titleButton: {flexShrink: 1, minWidth: 0},
  actions: {
    position: 'absolute',
    right: 10,
    height: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rightIcon: {
    position: 'absolute',
    right: 10,
    height: 40,
    width: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0)',
  },
  iconStyle: {
    height: '100%',
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  bold: {
    fontWeight: 'bold',
  },
});
export default function ThemedHeaderBar(props: HeaderBarProps) {
  const {border} = useDisplayColors();
  return <HeaderBar {...props} borderColor={border} />;
}
