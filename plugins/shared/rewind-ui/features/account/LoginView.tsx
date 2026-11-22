import Text from '../../components/Text';
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as reactNativeAnimatable from 'react-native-animatable';
import * as components from '../../components/index';
import * as constants from '../../theme/constants';
import icons from '../../theme/icons';
import locales from '../../locales/index';

interface Props {
  authorized: boolean;
  avatar?: string;
  nickname?: string;
  onRefresh(): void;
  onFetchPlaylists(): void;
  onChangeText(text: string): void;
  onWebview(): void;
}

const avatarSpacing = 0.05 * constants.DEVICE_HEIGHT;

export default class LoginView extends React.PureComponent<Props> {
  state = {showPublicForm: false};

  render() {
    const {authorized, avatar, nickname, onRefresh, onFetchPlaylists, onChangeText, onWebview} =
      this.props;
    const {showPublicForm} = this.state;
    return (
      <reactNativeAnimatable.View animation="fadeIn" useNativeDriver style={styles.container}>
        <ReactNative.View style={styles.profile}>
          {avatar ? (
            <ReactNative.Image source={{uri: avatar}} style={styles.avatar} />
          ) : (
            <components.Icon name={icons.ACCOUNT} size={50} />
          )}
          <Text style={styles.nickname}>{nickname}</Text>
        </ReactNative.View>
        {authorized && (
          <components.TextButton
            text="刷新歌单"
            onPress={onRefresh}
            style={styles.button}
            textStyle={{opacity: 1}}
          />
        )}
        <components.TextButton
          text={authorized ? '重新授权' : '账号授权登录'}
          onPress={onWebview}
          style={[styles.button, {marginTop: 16}]}
          textStyle={{opacity: 1}}
        />
        <components.TextButton
          text={showPublicForm ? '收起公开歌单' : '读取公开歌单'}
          onPress={() => this.setState({showPublicForm: !showPublicForm})}
          style={{minHeight: 48, marginTop: 16}}
        />
        {showPublicForm && (
          <ReactNative.View style={{alignItems: 'center'}}>
            <ReactNative.View style={styles.inputContainer}>
              <components.Input
                style={styles.input}
                placeholder={locales.INPUT_QQ_FETCH_PUBLIC_MIX}
                onChangeText={onChangeText}
                keyboardType="numeric"
              />
            </ReactNative.View>
            <components.TextButton
              onPress={onFetchPlaylists}
              style={styles.button}
              text={locales.CONFIRM}
              textStyle={{opacity: 1}}
            />
          </ReactNative.View>
        )}
      </reactNativeAnimatable.View>
    );
  }
}

const styles = ReactNative.StyleSheet.create({
  container: {flex: 1, width: '100%', paddingTop: 12, alignItems: 'center'},
  profile: {marginVertical: avatarSpacing, alignItems: 'center'},
  avatar: {width: 80, height: 80, borderRadius: 40},
  nickname: {fontSize: 18, marginTop: 10},
  inputContainer: {marginHorizontal: 15, justifyContent: 'center', marginBottom: 10},
  input: {
    fontSize: 18,
    textAlign: 'center',
    width: constants.DEVICE_WIDTH - 48,
    height: 46,
  },
  button: {
    minHeight: 48,
    width: 200,
    marginTop: 0.5 * avatarSpacing,
    borderRadius: 50,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: constants.COLORS.primary,
    padding: 10,
  },
});
