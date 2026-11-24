import React from 'react';
import {BackHandler, StyleSheet, View} from 'react-native';
import type {NativeEventSubscription} from 'react-native';
import {PageContainer, Icon} from '../shared/rewind-ui/components';
import Text from '../shared/rewind-ui/components/Text';
import {SpringScrollView} from '../shared/rewind-ui/components/Scrolling';
import {storage} from '../shared/rewind-ui/storage';
import keys from '../shared/rewind-ui/storage/keys';
import icons from '../shared/rewind-ui/theme/icons';
import locales from '../shared/rewind-ui/locales';
import restart from '../shared/rewind-ui/native/restart';
import {toast} from '../shared/rewind-ui/native/toast';
import {errorMessage} from '../shared/rewind-ui/utils/types';
import {Alert} from 'react-native';
import type {Navigation} from '../shared/rewind-ui/navigation/types';

const sources: Record<string, string> = {
  custom: '回听歌单',
  netEase: locales.NETEASE_MUSIC,
  qqMusic: locales.QQ_MUSIC,
};
const defaultOrder = Object.keys(sources);

interface State {
  apis: string[];
  changed: boolean;
}
export default class OrderPage extends React.PureComponent<
  {navigation: Pick<Navigation, 'goBack'>},
  State
> {
  state: State = {apis: defaultOrder, changed: false};
  backSubscription?: NativeEventSubscription;

  async componentDidMount() {
    this.backSubscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!this.state.changed) return false;
      this.alertChange();
      return true;
    });
    try {
      const read = async <T,>(key: string, defaults: T): Promise<T> => {
        try {
          return await storage.load<T>({key});
        } catch (error) {
          if (error instanceof Error && error.name === 'NotFoundError') return defaults;
          throw error;
        }
      };
      this.setState({apis: await read(keys.apisOrder, defaultOrder)});
    } catch (error) {
      toast('读取排序失败：' + errorMessage(error));
    }
  }
  componentWillUnmount() {
    this.backSubscription?.remove();
  }
  move = (index: number, delta: -1 | 1) => {
    this.setState(({apis}) => {
      const next = [...apis];
      [next[index], next[index + delta]] = [next[index + delta], next[index]];
      return {apis: next, changed: true};
    });
  };
  confirmChange = async () => {
    try {
      await storage.save({key: keys.apisOrder, data: this.state.apis});
      restart.restart();
    } catch (error) {
      toast('保存排序失败：' + errorMessage(error));
    }
  };
  removeStorage = async () => {
    try {
      await storage.remove({key: keys.apisOrder});
      this.setState({apis: defaultOrder, changed: false});
      toast(locales.CACHE_CLEARED);
    } catch (error) {
      toast('重置排序失败：' + errorMessage(error));
    }
  };
  alertChange = () =>
    Alert.alert(locales.WARN, locales.NEED_RELOAD_APP, [
      {text: locales.CANCEL, onPress: () => this.props.navigation.goBack(), style: 'cancel'},
      {text: locales.CONFIRM, onPress: this.confirmChange},
    ]);
  renderList = () => (
    <SpringScrollView contentStyle={styles.list}>
      {this.state.apis.map((item, index, items) => (
        <View key={item} style={styles.row}>
          <Text style={styles.label}>{sources[item]}</Text>
          <Icon
            name={icons.ARROW_UP}
            size={20}
            disabled={index === 0}
            accessibilityLabel="上移"
            onPress={() => this.move(index, -1)}
            style={styles.button}
          />
          <Icon
            name={icons.ARROW_DOWN}
            size={20}
            disabled={index === items.length - 1}
            accessibilityLabel="下移"
            onPress={() => this.move(index, 1)}
            style={styles.button}
          />
        </View>
      ))}
    </SpringScrollView>
  );
  render() {
    return (
      <PageContainer
        title="歌单来源顺序"
        goBack={this.props.navigation.goBack}
        rightIcon={[
          {name: icons.CHECK, onPress: this.alertChange},
          {name: icons.WINDOW_CLOSE, onPress: this.removeStorage},
        ]}
      >
        {this.renderList()}
      </PageContainer>
    );
  }
}
const styles = StyleSheet.create({
  list: {padding: 10, paddingHorizontal: 15},
  row: {flexDirection: 'row', alignItems: 'center'},
  label: {flex: 1},
  button: {padding: 12},
});
