import {createNavigationContainerRef} from '@react-navigation/native';
import type {AppRoutes, NavigateArgs} from '../navigation/types';
export const navigationRef = createNavigationContainerRef<AppRoutes>();
let navigate: (...args: NavigateArgs) => void = (...args) => {
  if (navigationRef.isReady()) navigationRef.navigate(...args);
};

export function bindNavigator(handler: typeof navigate) {
  const previous = navigate;
  navigate = handler;
  return () => {
    navigate = previous;
  };
}

export default {
  navigate(...args: NavigateArgs) {
    navigate(...args);
  },
};
