import {useDisplayColors} from '../theme/useDisplayColors';
import 'react';
import * as ReactNative from 'react-native';
const UComponent = function (e: ReactNative.SwitchProps) {
  const themeColors = useDisplayColors();

  return (
    <ReactNative.Switch
      trackColor={{
        true: themeColors.accent,
        false: themeColors.border,
      }}
      thumbColor={e.value ? themeColors.onAccent : themeColors.secondaryText}
      {...e}
    />
  );
};
export default UComponent;
