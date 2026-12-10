import {DisplayThemeContext} from '@openrewind/core';
import * as React from 'react';
import * as ReactNative from 'react-native';
class Input extends React.PureComponent<ReactNative.TextInputProps> {
  static contextType = DisplayThemeContext;

  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;

    const props = this.props;
    const {style, maxLength, ...rest} = props;
    return (
      <ReactNative.TextInput
        autoCorrect={false}
        maxLength={maxLength || 40}
        underlineColorAndroid={'transparent'}
        style={[
          {
            color: themeColors.text,
          },
          style,
        ]}
        placeholderTextColor={themeColors.secondaryText}
        selectionColor={themeColors.elevated}
        cursorColor={themeColors.accent}
        {...rest}
      />
    );
  }
}
export default Input;
