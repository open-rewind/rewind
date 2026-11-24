import * as React from 'react';
import * as reactNativeSpringScrollview from '../../../shared/rewind-ui/components/Scrolling';
import * as components from '../../../shared/rewind-ui/components/index';
import locales from '../../../shared/rewind-ui/locales/index';
import audioPlayer from '../../../shared/rewind-ui/native/audioPlayer';
import languageModule from '../../../shared/rewind-ui/native/language';
import type {ScreenProps} from '../../../shared/rewind-ui/navigation/types';
import {toast} from '../../../shared/rewind-ui/native/toast';
import {errorMessage} from '../../../shared/rewind-ui/utils/types';
import {getContext} from '../../../shared/rewind-ui/runtime';
class FeaturePage extends React.PureComponent<ScreenProps<'FeaturePage'>> {
  openEqualizer = async () => {
    try {
      await audioPlayer.openEqualizer();
    } catch (error) {
      toast(errorMessage(error));
    }
  };
  render() {
    const t = [
      {
        title: locales.LANGUAGE,
        subtitle: languageModule.language,
        onPress: () => this.props.navigation.navigate('LanguagePage'),
      },
      {
        title: locales.BACKGROUND,
        subtitle: locales.BACKGROUND_SUB,
        onPress: () => this.props.navigation.navigate('Skin'),
      },
      {
        title: locales.ORDER,
        subtitle: locales.ORDER_SUB,
        visible: getContext()
          .ui.pages()
          .some(({id}) => id === 'OrderPage'),
        onPress: () => getContext().rewindUi.navigate('OrderPage'),
      },
      {
        title: locales.CACHE,
        onPress: () => this.props.navigation.navigate('CachePage'),
      },
      {
        title: locales.MUSIC_NOTIFICATION,
        subtitle: locales.MUSIC_NOTIFICATION_SUB,
        onPress: () => this.props.navigation.navigate('MusicNotificationPage'),
      },
      {
        title: locales.EQUALIZER,
        subtitle: locales.EQUALIZER_SUB,
        onPress: this.openEqualizer,
      },
    ].filter((item) => item.visible !== false);
    return (
      <components.PageContainer
        title={locales.FEATURE}
        goBack={() => {
          return this.props.navigation.goBack();
        }}
      >
        <reactNativeSpringScrollview.SpringScrollView
          style={{
            padding: 10,
            paddingHorizontal: 15,
          }}
        >
          {t.map((t, key) => (
            <components.SettingItem
              key={key}
              title={t.title}
              subtitle={t.subtitle}
              onPress={t.onPress}
            />
          ))}
        </reactNativeSpringScrollview.SpringScrollView>
      </components.PageContainer>
    );
  }
}
export default FeaturePage;
