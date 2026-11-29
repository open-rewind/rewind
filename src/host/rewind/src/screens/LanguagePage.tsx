import SongRow from '../../../shared/rewind-ui/features/tracks/SongRow';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeSpringScrollview from '../../../shared/rewind-ui/components/Scrolling';
import * as components from '../../../shared/rewind-ui/components/index';
import icons from '../../../shared/rewind-ui/theme/icons';
import locales from '../../../shared/rewind-ui/locales/index';
import restartModule from '../../../shared/rewind-ui/native/restart';
import languageModule from '../../../shared/rewind-ui/native/language';
import {toast} from '../../../shared/rewind-ui/native/toast';
import {errorMessage} from '../../../shared/rewind-ui/utils/types';
import type {ScreenProps} from '../../../shared/rewind-ui/navigation/types';
const f = [
  {
    name: '中文/大陆',
    code: 'zh_CN',
  },
  {
    name: '中文/臺灣',
    code: 'zh_TW',
  },
  {
    name: '中文/香港',
    code: 'zh_HK',
  },
  {
    name: 'English',
    code: 'en_US',
  },
];
class LanguagePage extends React.PureComponent<
  ScreenProps<'LanguagePage'>,
  {language: string; changed: boolean}
> {
  backSubscription?: ReactNative.NativeEventSubscription;
  state = {
    language: languageModule.language,
    changed: false,
  };
  onBackPress = () => {
    return this.state.changed === true && (this.alertChange(), true);
  };
  confirmChange = async (language: string) => {
    try {
      await languageModule.setLanguageCode(language);
      restartModule.restart();
    } catch (error) {
      toast(errorMessage(error));
    }
  };
  goBack = () => {
    if (!this.onBackPress()) this.props.navigation.goBack();
  };
  changeLanguage = (language: string) => {
    this.setState({
      language,
      changed: !(language === languageModule.language),
    });
  };
  componentDidMount() {
    this.backSubscription = ReactNative.BackHandler.addEventListener(
      'hardwareBackPress',
      this.onBackPress,
    );
  }
  componentWillUnmount() {
    this.backSubscription?.remove();
  }
  alertChange() {
    const language = this.state.language;
    if (languageModule.language !== language) {
      ReactNative.Alert.alert(locales.CONFIRM_CHANGE_LANGUAGE, locales.NEED_RELOAD_APP, [
        {
          text: locales.CANCEL,
          onPress: () => {
            this.props.navigation.goBack();
          },
          style: 'cancel',
        },
        {
          text: locales.CONFIRM,
          onPress: () => {
            return this.confirmChange(language);
          },
        },
      ]);
    }
  }
  render() {
    const language = this.state.language;
    return (
      <components.PageContainer
        title={locales.LANGUAGE}
        goBack={this.goBack}
        rightIcon={{
          name: icons.CHECK,
          onPress: () => {
            return this.alertChange();
          },
        }}
      >
        <reactNativeSpringScrollview.SpringScrollView
          style={{
            flex: 1,
          }}
        >
          {f.map((n, t) => (
            <SongRow
              key={t}
              song={n.name}
              singer={n.code}
              index={t}
              isChecked={n.code === language}
              onPress={() => {
                return this.changeLanguage(n.code);
              }}
            />
          ))}
        </reactNativeSpringScrollview.SpringScrollView>
      </components.PageContainer>
    );
  }
}
export default LanguagePage;
