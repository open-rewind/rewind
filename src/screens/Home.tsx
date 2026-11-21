import React, {useState} from 'react';
import {Modal, Pressable, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TouchableBorderless, Icon} from '../components';
import {DEVICE_WIDTH} from '../theme/constants';
import icons from '../theme/icons';
import devMenu from '../native/devMenu';
import {isDebug} from '../native/info';
import Drawer from '../features/home/Drawer';
import HomeContent from '../features/home/HomeContent';
import type {ScreenProps, Navigation, NavigateArgs} from '../navigation/types';
import type {OnlineProvider} from '../services/providers';
import {ReducedMotionContext} from '../theme/motion';
import {ComponentsContext, hasBuiltinSource} from '../plugins/components';
import {openSourcePage, sourcePages} from '../plugins/pages';
import {toast} from '../native/toast';
import {errorMessage} from '../utils/types';

export default function Home({navigation}: ScreenProps<'Home'>) {
  const reducedMotion = React.useContext(ReducedMotionContext);
  const {top} = useSafeAreaInsets();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tab, setTab] = useState<OnlineProvider | 'custom'>('custom');
  const {sources = []} = React.useContext(ComponentsContext);
  const onlineTab = tab !== 'custom' && hasBuiltinSource(sources, tab);
  const drawerNavigation: Navigation = {
    ...navigation,
    navigate(...args: NavigateArgs) {
      setDrawerOpen(false);
      navigation.navigate(...args);
    },
  };
  return (
    <>
      <View style={{flex: 1, backgroundColor: '#000'}}>
        <HomeContent navigation={navigation} onProviderChange={setTab} />
        <TouchableBorderless
          accessibilityLabel="菜单"
          onPress={() => setDrawerOpen(true)}
          onLongPress={() => {
            if (isDebug) devMenu.show();
          }}
          style={{position: 'absolute', top, left: 10}}
        >
          <Icon name={icons.MENU} color="#fff" />
        </TouchableBorderless>
        <TouchableBorderless
          accessibilityLabel="搜索"
          onPress={() => {
            if (onlineTab) return navigation.navigate('SearchPage', {api: tab});
            const pages = sources.flatMap(sourcePages).filter((page) => page.view !== 'account');
            openSourcePage(navigation, pages).catch((reason) => toast(errorMessage(reason)));
          }}
          style={{position: 'absolute', top, right: 10}}
        >
          <Icon name={icons.MAGNIFY} color="#fff" />
        </TouchableBorderless>
      </View>
      <Modal
        visible={drawerOpen}
        transparent
        animationType={reducedMotion ? 'none' : 'fade'}
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={{flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.6)'}}>
          <View style={{width: DEVICE_WIDTH * 0.7}}>
            <Drawer navigation={drawerNavigation} onlineTab={onlineTab ? tab : undefined} />
          </View>
          <Pressable
            accessibilityLabel="关闭菜单"
            style={{flex: 1}}
            onPress={() => setDrawerOpen(false)}
          />
        </View>
      </Modal>
    </>
  );
}
