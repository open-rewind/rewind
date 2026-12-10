import {DisplayThemeContext} from '@openrewind/core';
import Text from '../components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import {Icon} from '../components';
class ActionRow extends React.PureComponent<{
  onPress?: () => void;
  title: string;
  value?: string | null;
  destructive?: boolean;
  icon?: string;
  disabled?: boolean;
}> {
  static contextType = DisplayThemeContext;

  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;

    const props = this.props;
    const {onPress, title, value, icon, destructive} = props;
    const color = destructive ? themeColors.danger : themeColors.text;
    return (
      <ReactNative.Pressable
        accessibilityRole="button"
        accessibilityLabel={value ? `${title} · ${value}` : title}
        disabled={props.disabled}
        onPress={onPress}
        style={({pressed}) => [u.row, pressed && {backgroundColor: themeColors.elevated}]}
      >
        {icon && <Icon name={icon} size={22} color={color} />}
        <ReactNative.View style={u.copy}>
          {value ? (
            <Text
              style={[
                u.text,
                u.listItemText,
                u.highlight,
                value.length > 10 && {
                  fontSize: 15,
                },
              ]}
            >
              {value}
            </Text>
          ) : null}
          <Text style={[u.text, u.listItemText, value && u.mini, destructive && {color}]}>
            {title}
          </Text>
        </ReactNative.View>
      </ReactNative.Pressable>
    );
  }
}
export default ActionRow;
const u = ReactNative.StyleSheet.create({
  row: {
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  copy: {flex: 1},
  text: {
    fontSize: 16,
    textAlign: 'left',
  },
  listItemText: {
    alignSelf: 'flex-start',
    textAlign: 'left',
  },
  mini: {
    marginTop: -2,
    fontSize: 12,
  },
  highlight: {
    fontWeight: 'bold',
  },
});
