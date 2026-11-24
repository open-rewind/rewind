import {toast} from '../../../shared/rewind-ui/native/toast';
import Text from '../../../shared/rewind-ui/components/Text';
import * as appStorage from '../../../shared/rewind-ui/storage/index';
import {mergeSettings} from '../../../shared/rewind-ui/settings/merge';
import * as React from 'react';
import * as ReactNative from 'react-native';
import reactNativeSlider from '../../../shared/rewind-ui/components/Slider';
import * as reactNativeSpringScrollview from '../../../shared/rewind-ui/components/Scrolling';
import * as components from '../../../shared/rewind-ui/components/index';
import * as defaults from '../../../shared/rewind-ui/settings/defaults';
import * as constants from '../../../shared/rewind-ui/theme/constants';
import names from '../../../shared/rewind-ui/events/names';
import icons from '../../../shared/rewind-ui/theme/icons';
import keysModule from '../../../shared/rewind-ui/storage/keys';
import locales from '../../../shared/rewind-ui/locales/index';
import * as events from '../../../shared/rewind-ui/events/index';
import restartModule from '../../../shared/rewind-ui/native/restart';
import type {Navigation} from '../../../shared/rewind-ui/navigation/types';
import {errorMessage} from '../../../shared/rewind-ui/utils/types';
import {getContext} from '../../../shared/rewind-ui/runtime';
type SettingValues = typeof defaults.defaultSettings;
class Settings extends React.Component<
  {navigation: Pick<Navigation, 'goBack'>},
  {settings: SettingValues; modified: boolean; modal: boolean}
> {
  scrollView: reactNativeSpringScrollview.SpringScrollView | null = null;
  state = {
    settings: defaults.defaultSettings,
    modified: false,
    modal: false,
  };
  save = async () => {
    if (!this.state.modified) {
      return false;
    }
    await appStorage.storage.save({
      key: keysModule.settings,
      data: this.state.settings,
    });
    events.emitter.emit(names.SettingsChanged);
    return true;
  };
  alertResetSettings = () => {
    ReactNative.Alert.alert(locales.WARN, locales.CONFIRM_RESET_ALL_SETTINGS, [
      {
        text: locales.CANCEL,
        onPress: function () {
          return null;
        },
        style: 'cancel',
      },
      {
        text: locales.CONFIRM,
        onPress: () => {
          return this.resetSettings();
        },
      },
    ]);
  };
  resetSettings = async () => {
    try {
      const settings = mergeSettings({}, defaults.defaultSettings);
      await appStorage.storage.save({
        key: keysModule.settings,
        data: settings,
      });
      this.setState({
        settings,
        modified: false,
      });
      events.emitter.emit(names.SettingsChanged);
    } catch (error) {
      toast(`设置保存失败：${errorMessage(error)}`);
    }
  };
  onValueChange = (e: number) => {
    this.setState((state) => ({
      settings: {...state.settings, bottomPadding: {...state.settings.bottomPadding, subtitle: e}},
      modified: true,
    }));
  };
  onSlidingComplete = function (e: number) {
    events.emitter.emit(names.BottomPaddingChange, e);
  };
  onTop = () => {
    return this.scrollView?.scrollToBegin();
  };
  renderSettingItems = () => {
    const settings = this.state.settings;
    return defaults.settingsMap.map((t, key) => {
      if (
        t === 'SECTION_GENERAL' ||
        t === 'SECTION_PLAY' ||
        t === 'SECTION_PLAYER_UI' ||
        t === 'SECTION_ADVANCED'
      ) {
        return (
          <components.Title key={t} style={C.sectionText}>
            {defaults.sectionsMap[t].title}
          </components.Title>
        );
      }
      const i = settings[t];
      const o = defaults.defaultSettings[t];
      if (t === 'bottomPadding') {
        return (
          <components.SettingItem
            key={key}
            title={o.title}
            subtitle={settings.bottomPadding.subtitle}
            onPress={this.onShowBottomPaddingModal}
            showChevron={true}
          />
        );
      }
      return (
        <ReactNative.TouchableNativeFeedback
          key={key}
          onPress={() => {
            return this.switchOptions(t);
          }}
        >
          <components.SettingItem
            key={key}
            title={o.title}
            subtitle={'subtitle' in o ? o.subtitle || null : null}
            switchButton={true}
            switched={t.startsWith('hide') || t === 'disabledRouterTransition' ? !i.on : i.on}
            onSwitch={() => {
              return this.switchOptions(t);
            }}
          />
        </ReactNative.TouchableNativeFeedback>
      );
    });
  };
  onModalClose = () => {
    this.setState({
      modal: false,
    });
  };
  restart = () => {
    this.save()
      .then(() => {
        restartModule.restart();
      })
      .catch((error) => {
        toast(`设置保存失败：${error.message}`);
      });
  };
  onShowBottomPaddingModal = () => {
    this.setState({
      modal: true,
    });
  };
  switchOptions = async (key: keyof SettingValues) => {
    const settings = {
      ...this.state.settings,
      [key]: {
        ...this.state.settings[key],
        on: !this.state.settings[key].on,
      },
    };
    const previous = this.state.settings;
    this.setState({
      settings,
      modified: true,
    });
    try {
      await appStorage.storage.save({
        key: keysModule.settings,
        data: settings,
      });
      this.setState({
        modified: false,
      });
      events.emitter.emit(names.SettingsChanged);
    } catch (error) {
      this.setState({
        settings: previous,
      });
      toast(`设置保存失败：${errorMessage(error)}`);
    }
  };
  async componentDidMount() {
    const stored = await appStorage.storage.load({
      key: keysModule.settings,
    });
    this.setState({
      settings: mergeSettings(stored, defaults.defaultSettings),
    });
  }
  componentWillUnmount() {
    this.save().catch((error) => toast(`设置保存失败：${error.message}`));
  }
  render() {
    const settings = this.state.settings;
    return (
      <components.PageContainer
        title={locales.SETTING}
        goBack={() => {
          return this.props.navigation.goBack();
        }}
        rightIcon={{
          name: icons.BACKUP_RESTORE,
          onPress: this.alertResetSettings,
        }}
        onTop={this.onTop}
      >
        <reactNativeSpringScrollview.SpringScrollView
          ref={(instance) => {
            this.scrollView = instance;
          }}
          style={{
            padding: 10,
            paddingHorizontal: 15,
          }}
        >
          {this.renderSettingItems()}
          <components.SettingItem
            title={locales.FEATURE}
            showChevron
            onPress={() => getContext().rewindUi.navigate('FeaturePage')}
          />
          <components.SettingItem
            title={locales.ABOUT}
            showChevron
            onPress={() => getContext().rewindUi.navigate('About')}
          />
          {getContext()
            .ui.pages('settings')
            .map((page) => (
              <components.SettingItem
                key={page.id}
                title={page.title}
                showChevron
                onPress={() => getContext().ui.navigate(page.id)}
              />
            ))}
          <ReactNative.TouchableOpacity onPress={this.restart}>
            <Text style={C.text}>{locales.RESTART_APP}</Text>
          </ReactNative.TouchableOpacity>
          <ReactNative.View
            style={{
              height: 100,
            }}
          />
          <ReactNative.Modal
            visible={this.state.modal}
            onRequestClose={this.onModalClose}
            transparent={true}
            animationType={'fade'}
          >
            <ReactNative.View
              style={{
                height: constants.DEVICE_HEIGHT / 2,
                width: '100%',
                backgroundColor: 'rgba(0,0,0,0)',
              }}
            >
              <ReactNative.View style={C.modal}>
                <components.Background />
                {React.createElement(reactNativeSlider, {
                  style: {
                    width: '90%',
                  },
                  maximumTrackTintColor: constants.COLORS.primaryAlpha70,
                  minimumTrackTintColor: constants.COLORS.primaryAlpha10,
                  thumbTintColor: constants.COLORS.primary,
                  value: settings.bottomPadding.subtitle,
                  maximumValue: 100,
                  onValueChange: this.onValueChange,
                  onSlidingComplete: this.onSlidingComplete,
                  step: 1,
                })}
                <Text style={C.text}>
                  {locales.RELATIVE_VALUE}
                  {':'}
                  {String(settings.bottomPadding.subtitle)}
                </Text>
                <ReactNative.TouchableOpacity onPress={this.onModalClose}>
                  <Text
                    style={[
                      C.text,
                      {
                        marginTop: 20,
                        fontSize: 18,
                      },
                    ]}
                  >
                    {locales.CONFIRM}
                  </Text>
                </ReactNative.TouchableOpacity>
              </ReactNative.View>
            </ReactNative.View>
          </ReactNative.Modal>
        </reactNativeSpringScrollview.SpringScrollView>
      </components.PageContainer>
    );
  }
}
const C = ReactNative.StyleSheet.create({
  modal: {
    height: '50%',
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
  },
  text: {
    fontSize: 14,
    alignSelf: 'center',
    marginTop: 20,
  },
  sectionText: {
    marginVertical: 5,
    paddingLeft: 10,
  },
});
export default Settings;
