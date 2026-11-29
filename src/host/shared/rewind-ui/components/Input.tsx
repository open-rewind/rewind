import * as React from 'react';
import * as ReactNative from 'react-native';
import * as constants from '../theme/constants';
class Input extends React.PureComponent<ReactNative.TextInputProps> {
  render() {
    const props = this.props;
    const {style, maxLength, ...rest} = props;
    return (
      <ReactNative.TextInput
        autoCorrect={false}
        maxLength={maxLength || 40}
        underlineColorAndroid={'transparent'}
        style={[
          {
            color: constants.palette.text,
          },
          style,
        ]}
        placeholderTextColor={constants.palette.secondaryText}
        selectionColor={constants.palette.elevated}
        cursorColor={constants.palette.accent}
        {...rest}
      />
    );
  }
}
export default Input;
