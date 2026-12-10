import {themedStyles} from '../theme/useDisplayColors';
import {DisplayThemeContext} from '@openrewind/core';
import React from 'react';
import {View, Text, Pressable, StyleSheet} from 'react-native';
import PagerView from '../components/Pager';
import type {PagerProps} from '../components/Pager';
import type {ColorValue} from 'react-native';
interface Props extends PagerProps {
  tabNames?: string[];
  tabTextColor?: ColorValue;
  tabSelectedTextColor?: ColorValue;
  tabIndicatorColor?: ColorValue;
  tabBackground?: ColorValue;
  tabIndicatorHeight?: number;
}

export default class TabbedViewPager extends React.Component<Props, {index: number}> {
  static contextType = DisplayThemeContext;

  pager: React.ComponentRef<typeof PagerView> | null = null;
  state = {index: this.props.initialPage ?? 0};
  setPage = (index: number) => this.pager!.setPage(index);
  setPageWithoutAnimation = (index: number) => this.pager!.setPageWithoutAnimation(index);
  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const styles = resolveStyles(themeColors);

    const {
      tabNames,
      tabTextColor = themeColors.secondaryText,
      tabSelectedTextColor = themeColors.accent,
      tabIndicatorColor = themeColors.accent,
      tabBackground = 'transparent',
      tabIndicatorHeight = 2,
      style,
      onPageSelected,
      children,
      ...props
    } = this.props;
    return (
      <View style={[{flex: 1}, style]}>
        {tabNames && (
          <View style={[styles.tabs, {backgroundColor: tabBackground}]}>
            {tabNames.map((title, index) => (
              <Pressable
                key={index}
                accessibilityRole="tab"
                accessibilityState={{selected: index === this.state.index}}
                onPress={() => this.setPage(index)}
                style={[
                  styles.tab,
                  {
                    borderBottomWidth: tabIndicatorHeight,
                    borderBottomColor:
                      index === this.state.index ? tabIndicatorColor : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.label,
                    {color: index === this.state.index ? tabSelectedTextColor : tabTextColor},
                  ]}
                >
                  {title}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        <PagerView
          {...props}
          ref={(pager) => {
            this.pager = pager;
          }}
          style={{flex: 1}}
          initialPage={this.state.index}
          onPageSelected={(event) => {
            this.setState({index: event.nativeEvent.position});
            onPageSelected?.(event);
          }}
        >
          {React.Children.map(
            children,
            (child, index) =>
              child && (
                <View key={index} style={{flex: 1}} collapsable={false}>
                  {child}
                </View>
              ),
          )}
        </PagerView>
      </View>
    );
  }
}
const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    tabs: {
      flexDirection: 'row',
      marginHorizontal: 20,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: themeColors.border,
    },
    tab: {flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 8},
    label: {fontSize: 15, fontWeight: '600', textAlign: 'center'},
  }),
);
