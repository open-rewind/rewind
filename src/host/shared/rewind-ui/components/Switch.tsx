import 'react';
import * as ReactNative from 'react-native';
import * as constants from '../theme/constants';
const UComponent = function (e: ReactNative.SwitchProps) {
  return (
    <ReactNative.Switch
      trackColor={{
        true: constants.palette.accent,
        false: constants.palette.border,
      }}
      thumbColor={e.value ? constants.palette.onAccent : constants.palette.secondaryText}
      {...e}
    />
  );
};
export default UComponent;
