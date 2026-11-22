import React, {useState, useSyncExternalStore} from 'react';
import {Modal, Pressable, View} from 'react-native';
import {PluginView} from '@openrewind/core';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TouchableBorderless, Icon} from '../../../shared/rewind-ui/components';
import {DEVICE_WIDTH} from '../../../shared/rewind-ui/theme/constants';
import icons from '../../../shared/rewind-ui/theme/icons';
import devMenu from '../../../shared/rewind-ui/native/devMenu';
import {isDebug} from '../../../shared/rewind-ui/native/info';
import Drawer from '../features/home/Drawer';
import type {Navigation, NavigateArgs} from '../../../shared/rewind-ui/navigation/types';
import {ReducedMotionContext} from '../../../shared/rewind-ui/theme/motion';
import {getContext} from '../../../shared/rewind-ui/runtime';

export default function Home() {
  const ctx = getContext();
  useSyncExternalStore(
    (listener) => ctx.ui.subscribe(listener),
    () => ctx.ui.getRevision(),
  );
  const reducedMotion = React.useContext(ReducedMotionContext);
  const {top} = useSafeAreaInsets();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerNavigation: Navigation = {
    goBack: () => void ctx.ui.back(),
    navigate(...args: NavigateArgs) {
      setDrawerOpen(false);
      ctx.rewindUi.navigate(...args);
    },
  };
  return (
    <>
      <View style={{flex: 1, backgroundColor: '#000'}}>
        {ctx.ui.entries('rewind.home').map((entry) => (
          <PluginView key={entry.id} entry={entry} />
        ))}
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
        {ctx.ui.pages().some(({id}) => id === 'SearchPage') && (
          <TouchableBorderless
            accessibilityLabel="搜索"
            onPress={() => ctx.ui.navigate('SearchPage')}
            style={{position: 'absolute', top, right: 10}}
          >
            <Icon name={icons.MAGNIFY} color="#fff" />
          </TouchableBorderless>
        )}
      </View>
      <Modal
        visible={drawerOpen}
        transparent
        animationType={reducedMotion ? 'none' : 'fade'}
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={{flex: 1, flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.6)'}}>
          <View style={{width: DEVICE_WIDTH * 0.7}}>
            <Drawer navigation={drawerNavigation} onClose={() => setDrawerOpen(false)} />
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
