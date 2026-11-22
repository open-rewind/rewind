import {ToastAndroid} from 'react-native';
import {isConsumerActive} from '../runtime';
export function toast(value: unknown, duration = ToastAndroid.SHORT) {
  if (value && isConsumerActive()) ToastAndroid.show(String(value), duration);
}
export default ToastAndroid;
