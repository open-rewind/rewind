import * as React from 'react';
import * as ReactNative from 'react-native';
import * as components from '../../../src/host/shared/rewind-ui/components/index';
import Text from '../../../src/host/shared/rewind-ui/components/Text';
import locales from '../../../src/host/shared/rewind-ui/locales/index';
import icons from '../../../src/host/shared/rewind-ui/theme/icons';
import {Netease} from '../../../src/host/shared/catalog-ui/services/index';
import type {UserProfile} from '../../../src/host/shared/rewind-ui/navigation/types';
import {errorMessage} from '../../../src/host/shared/rewind-ui/utils/types';

interface State {
  data: UserProfile[];
  search: string;
  loading: boolean;
  message: string | null;
}

class SearchUser extends React.PureComponent<
  {isOpen: boolean; onModalClose(): void; onSelected(user: UserProfile): void},
  State
> {
  state: State = {data: [], search: '', loading: false, message: null};
  request = 0;

  componentDidUpdate(previous: typeof this.props) {
    if (previous.isOpen && !this.props.isOpen) {
      this.changeSearch('');
    }
  }

  componentWillUnmount() {
    this.request++;
  }

  changeSearch = (search: string) => {
    this.request++;
    this.setState({search, data: [], loading: false, message: null});
  };

  searchUser = async () => {
    const keywords = this.state.search.trim();
    if (!keywords || this.state.loading) return;
    ReactNative.Keyboard.dismiss();
    const request = ++this.request;
    this.setState({data: [], loading: true, message: null});
    try {
      const response = await Netease.search({keywords, type: 1002});
      if (response.code !== 200) {
        throw new Error(response.message || `搜索失败（${response.code}）`);
      }
      if (request !== this.request) return;
      const data = response.result?.userprofiles ?? [];
      this.setState({data, loading: false, message: data.length ? null : locales.SEARCH_NO_USERS});
    } catch (error) {
      if (request === this.request) {
        this.setState({loading: false, message: errorMessage(error)});
      }
    }
  };

  render() {
    const {isOpen, onModalClose, onSelected} = this.props;
    const {search, loading, data, message} = this.state;
    const disabled = !search.trim() || loading;
    return (
      <ReactNative.Modal visible={isOpen} onRequestClose={onModalClose} animationType={'fade'}>
        <components.PageContainer
          title={locales.SEARCH_USERS}
          goBack={onModalClose}
          backIcon={{name: icons.WINDOW_CLOSE}}
        >
          <ReactNative.View style={styles.form}>
            <components.Input
              accessibilityLabel={locales.SEARCH_NETEASE_NICKNAME}
              placeholder={locales.SEARCH_NETEASE_NICKNAME}
              value={search}
              onChangeText={this.changeSearch}
              onSubmitEditing={this.searchUser}
              returnKeyType="search"
              style={styles.input}
            />
            <ReactNative.Pressable
              accessibilityRole="button"
              accessibilityLabel={locales.SEARCH}
              accessibilityState={{disabled, busy: loading}}
              disabled={disabled}
              onPress={this.searchUser}
              style={({pressed}) => [styles.search, (disabled || pressed) && styles.dimmed]}
            >
              <Text>{locales.SEARCH}</Text>
            </ReactNative.Pressable>
          </ReactNative.View>
          <ReactNative.ScrollView keyboardShouldPersistTaps="handled">
            {loading && <ReactNative.ActivityIndicator color="#fff" style={styles.message} />}
            {message && (
              <Text accessibilityLiveRegion="polite" style={styles.message}>
                {message}
              </Text>
            )}
            {data.map((item) => (
              <components.ListItem
                key={item.userId}
                title={item.nickname}
                subtitle={item.signature}
                img={item.avatarUrl}
                onPress={() => onSelected(item)}
              />
            ))}
          </ReactNative.ScrollView>
        </components.PageContainer>
      </ReactNative.Modal>
    );
  }
}
export default SearchUser;

const styles = ReactNative.StyleSheet.create({
  form: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  input: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    fontSize: 16,
  },
  search: {
    minWidth: 64,
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  dimmed: {opacity: 0.6},
  message: {margin: 20, textAlign: 'center'},
});
