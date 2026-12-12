// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {themedStyles} from '../../shared/rewind-ui/theme/useDisplayColors';
import {DisplayThemeContext} from '@openrewind/core';
import React from 'react';
import {AccessibilityInfo, Pressable, StyleSheet, View} from 'react-native';
import type {
  PagerViewOnPageSelectedEvent,
  PageScrollStateChangedNativeEventData,
} from 'react-native-pager-view';
import type {TrackFields} from '../../shared/catalog-ui/services/track';
import {extractFullInfo} from '../../shared/catalog-ui/services/trackInfo';
import Artwork from '../../shared/rewind-ui/components/Artwork';
import Pager from '../../shared/rewind-ui/components/Pager';
import parseArtist from '../../shared/rewind-ui/utils/parseArtist';
import TrackTitle from './TrackTitle';

interface Props {
  restoreFocus: boolean;
  playerOpen(): void;
  prev(): void;
  next(): void;
  index: number;
  data: readonly TrackFields[];
  unknown: boolean;
  previousIndex: number;
  nextIndex: number;
  currentMiniLyric?: string | false;
  playbackError?: string;
  onArtworkLoad(uri: string): void;
}
export default class MiniPlayerContent extends React.PureComponent<Props> {
  static contextType = DisplayThemeContext;

  private readonly openButton = React.createRef<React.ComponentRef<typeof View>>();
  componentDidUpdate(previous: Props) {
    if (!previous.restoreFocus && this.props.restoreFocus) {
      void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => {
        if (enabled && this.props.restoreFocus && this.openButton.current)
          AccessibilityInfo.sendAccessibilityEvent(this.openButton.current, 'focus');
      });
    }
  }
  private pager: React.ComponentRef<typeof Pager> | null = null;
  private scrollState: PageScrollStateChangedNativeEventData['pageScrollState'] = 'idle';

  private open = () => {
    if (this.scrollState === 'idle') this.props.playerOpen();
  };
  private onPageScrollStateChanged = (
    state: PageScrollStateChangedNativeEventData['pageScrollState'],
  ) => {
    this.scrollState = state;
  };
  private onPageSelected = ({nativeEvent: {position}}: PagerViewOnPageSelectedEvent) => {
    if (position === 1) return;
    if (position === 0) this.props.prev();
    else this.props.next();
    this.pager?.setPageWithoutAnimation(1);
  };
  private renderTrack = (position: number) => {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const styles = resolveStyles(themeColors);

    const {index, data, unknown, previousIndex, nextIndex, currentMiniLyric, playbackError} =
      this.props;
    const trackIndex = [previousIndex, index, nextIndex][position];
    if (trackIndex < 0 && !(unknown && position === 2))
      return <View key={position} style={styles.page} collapsable={false} />;
    const track = unknown && position === 2 ? null : extractFullInfo(data[trackIndex]);
    const secondary =
      (position === 1 && (playbackError || currentMiniLyric)) || parseArtist(track?.singer);
    const content = (
      <>
        <Artwork
          uri={track?.img}
          fadeDuration={0}
          style={styles.cover}
          onLoad={position === 1 ? this.props.onArtworkLoad : undefined}
        />
        <TrackTitle
          viewStyle={styles.details}
          titleStyle={styles.title}
          authorStyle={position === 1 && playbackError ? styles.error : styles.subtitle}
          title={track ? track.song : '下一首 FM'}
          subtitle={secondary}
          numberOfLines={1}
          alias={track?.alias}
        />
      </>
    );
    return (
      <View key={position} style={styles.page} collapsable={false}>
        {position === 1 ? (
          <Pressable
            ref={this.openButton}
            accessibilityRole="button"
            accessibilityLabel={['展开播放器', track?.song, playbackError]
              .filter(Boolean)
              .join('，')}
            onPress={this.open}
            style={({pressed}) => [styles.track, pressed && styles.pressed]}
          >
            {content}
          </Pressable>
        ) : (
          <View style={styles.track} importantForAccessibility="no-hide-descendants">
            {content}
          </View>
        )}
      </View>
    );
  };
  render() {
    const themeColors = this.context as React.ContextType<typeof DisplayThemeContext>;
    const styles = resolveStyles(themeColors);

    return (
      <Pager
        ref={(pager) => {
          this.pager = pager;
        }}
        onPageSelected={this.onPageSelected}
        initialPage={1}
        style={styles.pager}
        onPageScrollStateChanged={this.onPageScrollStateChanged}
      >
        {[0, 1, 2].map(this.renderTrack)}
      </Pager>
    );
  }
}
const resolveStyles = themedStyles((themeColors) =>
  StyleSheet.create({
    pager: {flex: 1, height: '100%'},
    page: {height: '100%'},
    track: {flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 10, gap: 10},
    pressed: {opacity: 0.75},
    cover: {width: 42, height: 42, borderRadius: 7},
    details: {flex: 1},
    title: {fontSize: 15, fontWeight: '700', color: themeColors.text},
    subtitle: {fontSize: 12, color: '#ffffffd9', opacity: 1},
    error: {fontSize: 12, color: '#fff', opacity: 1},
  }),
);
