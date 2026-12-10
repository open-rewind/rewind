import React from 'react';
import {ActivityIndicator, RefreshControl, ScrollView} from 'react-native';
import type {
  Animated,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewProps,
  StyleProp,
  ViewStyle,
} from 'react-native';
type Offset = {x?: Animated.Value; y?: Animated.Value};
type ScrollOptions = {x?: number; y?: number; animated?: boolean};
interface LoadingProps {
  onRefresh?: () => void | Promise<unknown>;
  onLoading?: () => void | Promise<unknown>;
  onNativeContentOffsetExtract?: Offset;
  renderHeader?: () => React.ReactElement | null;
  renderFooter?: () => React.ReactElement | null;
}
interface LoadingState {
  refreshing: boolean;
  loading: boolean;
  allLoaded: boolean;
}
export type SpringScrollViewProps = Omit<ScrollViewProps, 'onRefresh'> &
  LoadingProps & {contentStyle?: StyleProp<ViewStyle>};

function trackOffset(
  event: NativeSyntheticEvent<NativeScrollEvent>,
  offset: Offset | undefined,
  listener: ScrollViewProps['onScroll'],
) {
  if (offset) {
    offset.x?.setValue(event.nativeEvent.contentOffset.x);
    offset.y?.setValue(event.nativeEvent.contentOffset.y);
  }
  listener?.(event);
}

export class SpringScrollView extends React.Component<SpringScrollViewProps, LoadingState> {
  scrollView: React.ComponentRef<typeof ScrollView> | null = null;
  state = {refreshing: false, loading: false, allLoaded: false};
  lastLoadHeight: number | null = null;
  contentHeight = 0;
  scrollTo = (options: ScrollOptions) => this.scrollView!.scrollTo(options);
  scrollToBegin = (animated = true) => this.scrollTo({x: 0, y: 0, animated});
  endRefresh = () => this.setState({refreshing: false});
  endLoading = (allLoaded = false) => this.setState({loading: false, allLoaded});
  refresh = () => {
    this.lastLoadHeight = null;
    this.setState({refreshing: true, allLoaded: false});
    const pending = this.props.onRefresh!();
    if (pending) pending.finally(this.endRefresh);
  };
  loadMore = () => {
    if (
      this.state.loading ||
      this.state.allLoaded ||
      !this.props.onLoading ||
      this.lastLoadHeight === this.contentHeight
    )
      return;
    this.lastLoadHeight = this.contentHeight;
    this.setState({loading: true}, () => {
      const pending = this.props.onLoading!();
      if (pending) pending.finally(() => this.setState({loading: false}));
    });
  };
  onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    trackOffset(event, this.props.onNativeContentOffsetExtract, this.props.onScroll);
    const {contentOffset, contentSize, layoutMeasurement} = event.nativeEvent;
    this.contentHeight = contentSize.height;
    if (contentOffset.y + layoutMeasurement.height >= contentSize.height - 120) this.loadMore();
  };
  render() {
    const {
      onRefresh,
      onLoading,
      onNativeContentOffsetExtract,
      renderHeader,
      renderFooter,
      children,
      style,
      contentStyle,
      contentContainerStyle,
      ...props
    } = this.props;
    return (
      <ScrollView
        {...props}
        style={[{flex: 1}, style]}
        ref={(view) => {
          this.scrollView = view;
        }}
        contentContainerStyle={[contentStyle, contentContainerStyle]}
        onScrollBeginDrag={(event) => {
          this.lastLoadHeight = null;
          this.props.onScrollBeginDrag?.(event);
        }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={this.onScroll}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={this.state.refreshing}
              onRefresh={this.refresh}
              tintColor="#fff"
              colors={['#fff']}
            />
          ) : undefined
        }
      >
        {renderHeader?.()}
        {children}
        {renderFooter?.()}
        {this.state.loading && <ActivityIndicator color="#fff" style={{padding: 16}} />}
      </ScrollView>
    );
  }
}
