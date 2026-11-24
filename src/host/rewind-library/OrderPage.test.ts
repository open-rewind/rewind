import {jest} from '@jest/globals';
const save = jest.fn<() => Promise<void>>();
const restart = jest.fn();
jest.unstable_mockModule('../shared/rewind-ui/storage', () => ({storage: {save}}));
jest.unstable_mockModule('../shared/rewind-ui/native/restart', () => ({default: {restart}}));
jest.unstable_mockModule('../shared/rewind-ui/native/toast', () => ({toast: jest.fn()}));
jest.unstable_mockModule('react-native', () => ({
  StyleSheet: {create: <T>(value: T) => value},
  Alert: undefined,
  BackHandler: undefined,
  View: undefined,
}));
jest.unstable_mockModule('../shared/rewind-ui/components', () => ({
  PageContainer: undefined,
  Icon: undefined,
}));
jest.unstable_mockModule('../shared/rewind-ui/components/Text', () => ({default: undefined}));
jest.unstable_mockModule('../shared/rewind-ui/components/Scrolling', () => ({
  SpringScrollView: undefined,
}));
jest.unstable_mockModule('../shared/rewind-ui/locales', () => ({default: {}}));
const {default: OrderPage} = await import('./OrderPage');
test('排序按钮保持数组内容，保存完成后才重启，保存失败不重启', async () => {
  const page = new OrderPage({navigation: {goBack() {}}});
  page.setState = (update) => {
    page.state = {
      ...page.state,
      ...(typeof update === 'function' ? update(page.state, page.props) : update),
    };
  };
  page.move(2, -1);
  expect(page.state.apis).toEqual(['custom', 'qqMusic', 'netEase']);
  const completions: (() => void)[] = [];
  save.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        completions.push(resolve);
      }),
  );
  const pending = page.confirmChange();
  expect(restart).not.toHaveBeenCalled();
  completions[0]();
  await pending;
  expect(restart).toHaveBeenCalledTimes(1);
  save.mockRejectedValue(new Error('写入失败'));
  await page.confirmChange();
  expect(restart).toHaveBeenCalledTimes(1);
});
