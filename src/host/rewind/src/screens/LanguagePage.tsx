import {themedStyles} from '../../../shared/rewind-ui/theme/useDisplayColors';
import {DisplayThemeContext} from '@openrewind/core';
import * as React from 'react';
import {
  Alert,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  type NativeEventSubscription,
} from 'react-native';
import {Icon, PageContainer} from '../../../shared/rewind-ui/components';
import icons from '../../../shared/rewind-ui/theme/icons';
import locales from '../../../shared/rewind-ui/locales/index';
import restartModule from '../../../shared/rewind-ui/native/restart';
import languageModule, {languageNames} from '../../../shared/rewind-ui/native/language';
import {toast} from '../../../shared/rewind-ui/native/toast';
import {errorMessage} from '../../../shared/rewind-ui/utils/types';
import type {ScreenProps} from '../../../shared/rewind-ui/navigation/types';
class LanguagePage extends React.PureComponent<ScreenProps<'LanguagePage'>, {language: string}> {
  static contextType = DisplayThemeContext;

  backSubscription?: NativeEventSubscription;
  state = {language: languageModule.language};
  onBackPress = () => {
    if (this.state.language === languageModule.language) return false;
    this.alertChange();
    return true;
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
  componentDidMount() {
    this.backSubscription = BackHandler.addEventListener('hardwareBackPress', this.onBackPress);
  }
  componentWillUnmount() {
    this.backSubscription?.remove();
  }
  alertChange() {
    const language = this.state.language;
    Alert.alert(locales.CONFIRM_CHANGE_LANGUAGE, locales.NEED_RELOAD_APP, [
      {text: locales.CANCEL, onPress: this.props.navigation.goBack, style: 'cancel'},
      {text: locales.CONFIRM, onPress: () => this.confirmChange(language)},
    ]);
  }
  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const styles = resolveStyles(themeColors);

    const {language} = this.state;
    return (
      <PageContainer
        title={locales.LANGUAGE}
        goBack={this.goBack}
        rightIcon={
          language !== languageModule.language
            ? {
                name: icons.CHECK,
                accessibilityLabel: locales.CONFIRM,
                onPress: () => this.alertChange(),
              }
            : undefined
        }
      >
        <ScrollView contentContainerStyle={styles.content}>
          {Object.entries(languageNames).map(([code, name]) => (
            <Pressable
              key={code}
              accessibilityLabel={name}
              accessibilityRole="radio"
              accessibilityState={{checked: code === language}}
              onPress={() => this.setState({language: code})}
              style={({pressed}) => [styles.row, pressed && styles.pressed]}
            >
              <Text style={styles.label}>{name}</Text>
              {code === language && (
                <Icon name={icons.CHECK} size={20} color={themeColors.accent} />
              )}
            </Pressable>
          ))}
        </ScrollView>
      </PageContainer>
    );
  }
}
export default LanguagePage;

const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    content: {paddingHorizontal: 20, paddingVertical: 8},
    row: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomColor: themeColors.border,
      borderBottomWidth: StyleSheet.hairlineWidth,
      gap: 12,
    },
    pressed: {opacity: 0.7},
    label: {color: themeColors.text, fontSize: 16, flex: 1},
  }),
);
