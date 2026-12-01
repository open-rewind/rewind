// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {jest} from '@jest/globals';
import renderer, {act} from 'react-test-renderer';
import {displayColors} from '../../rewind-ui/theme/artworkColors';

Object.assign(globalThis, {IS_REACT_ACT_ENVIRONMENT: true});
let scheme = 'light';
jest.unstable_mockModule('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Pressable: 'Pressable',
  useColorScheme: () => scheme,
  StyleSheet: {create: (styles: object) => styles},
}));
jest.unstable_mockModule('../../rewind-ui/native/language', () => ({default: {language: 'zh_CN'}}));
const {default: AlbumCredits} = await import('./AlbumCredits');

test('专辑资料只显示已提供的内容，将实体、换行和段落显示为纯文本', async () => {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<AlbumCredits company="  " description="<p>&nbsp;</p>" />);
  });
  try {
    expect(tree.toJSON()).toBeNull();
    await act(async () => {
      tree.update(
        <AlbumCredits
          publishTime="2019-07-26"
          company="R&amp;B"
          description="<p>&ldquo;YOUNG&rdquo;<br/>第二行</p><p>第三段&#10;接续</p>"
        />,
      );
    });
    const visible = tree.root.findAllByProps({selectable: true});
    expect(visible[0].props.style).toContainEqual({color: displayColors(true).secondaryText});
    expect(visible.map((item) => item.children.join(''))).toEqual([
      '发行日期 · 2019-07-26',
      '发行公司 · R&B',
      '“YOUNG”\n第二行\n\n第三段\n接续',
    ]);
    expect(tree.root.findAllByProps({accessibilityRole: 'button'})).toHaveLength(0);
    scheme = 'dark';
    await act(async () => tree.update(<AlbumCredits description="一行简介" />));
    expect(tree.root.findByProps({selectable: true}).props.style).toContainEqual({
      color: displayColors(false).text,
    });
  } finally {
    await act(async () => tree.unmount());
  }
});

test('随排版行数决定展开按钮，并在收起和换宽时更新无障碍状态', async () => {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<AlbumCredits description="随窗口与系统字号重排的专辑介绍" />);
  });
  try {
    const measure = (count: number) =>
      tree.root
        .findByProps({importantForAccessibility: 'no-hide-descendants'})
        .props.onTextLayout({nativeEvent: {lines: Array.from({length: count}, () => ({}))}});
    const visible = () => tree.root.findByProps({selectable: true});
    const button = () => tree.root.findByProps({accessibilityRole: 'button'});
    await act(async () => measure(4));
    expect(tree.root.findAllByProps({accessibilityRole: 'button'})).toHaveLength(0);
    await act(async () => measure(5));
    expect(button().props.accessibilityState.expanded).toBe(false);
    expect(visible().props.numberOfLines).toBe(4);
    await act(async () => button().props.onPress());
    expect(button().props.accessibilityState.expanded).toBe(true);
    expect(visible().props.numberOfLines).toBeUndefined();
    await act(async () => button().props.onPress());
    expect(visible().props.numberOfLines).toBe(4);
    await act(async () => measure(3));
    expect(tree.root.findAllByProps({accessibilityRole: 'button'})).toHaveLength(0);
  } finally {
    await act(async () => tree.unmount());
  }
});
