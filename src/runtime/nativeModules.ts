// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import * as Clipboard from '@react-native-clipboard/clipboard';
import * as NetInfo from '@react-native-community/netinfo';
import * as Slider from '@react-native-community/slider';
import * as Navigation from '@react-navigation/native';
import * as NativeStack from '@react-navigation/native-stack';
import * as Lottie from 'lottie-react-native';
import * as BlobUtil from 'react-native-blob-util';
import * as ImagePicker from 'react-native-image-crop-picker';
import * as LinearGradient from 'react-native-linear-gradient';
import * as PagerView from 'react-native-pager-view';
import * as PopupMenu from 'react-native-popup-menu';
import * as SafeArea from 'react-native-safe-area-context';
import * as Screens from 'react-native-screens';
import * as IconSet from 'react-native-vector-icons/lib/create-icon-set';
import * as Video from 'react-native-video';
import * as WebView from 'react-native-webview';
import * as ZodMini from 'zod/mini';
import * as RewindUI from '@openrewind/core/ui';

/** 编译进 APK 的通用视图与平台能力；插件共享同一原生模块和 Context。 */
const modules = {
  '@openrewind/core/ui': RewindUI,
  '@react-native-clipboard/clipboard': Clipboard,
  '@react-native-community/netinfo': NetInfo,
  '@react-native-community/slider': Slider,
  '@react-navigation/native': Navigation,
  '@react-navigation/native-stack': NativeStack,
  'lottie-react-native': Lottie,
  'react-native-blob-util': BlobUtil,
  'react-native-image-crop-picker': ImagePicker,
  'react-native-linear-gradient': LinearGradient,
  'react-native-pager-view': PagerView,
  'react-native-popup-menu': PopupMenu,
  'react-native-safe-area-context': SafeArea,
  'react-native-screens': Screens,
  'react-native-vector-icons/lib/create-icon-set': IconSet,
  'react-native-video': Video,
  'react-native-webview': WebView,
  'zod/mini': ZodMini,
};

// Metro 的 namespace 对象未必保留 __esModule；独立包按 ESM 读取 default 导出。
export const nativeModules = Object.fromEntries(
  Object.entries(modules).map(([name, namespace]) => [name, {...namespace, __esModule: true}]),
);
