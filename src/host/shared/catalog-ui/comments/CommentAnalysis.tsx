import {useRef, useState} from 'react';
import {Modal, Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {SafeAreaProvider, SafeAreaView} from 'react-native-safe-area-context';
import Pager from '../../rewind-ui/components/Pager';
import HeaderBar from '../../rewind-ui/components/HeaderBar';
import Text from '../../rewind-ui/components/Text';
import Spinkit from '../../rewind-ui/components/Spinkit';
import locales from '../../rewind-ui/locales';
import {palette} from '../../rewind-ui/theme/constants';
import {parseArtist} from '../../rewind-ui/utils';
import CommentBubble from './CommentBubble';
import {isNeteaseComment, type CommentItem} from './formatItem';
import type {extractFullInfo} from '../services/trackInfo';

interface Props {
  hotComments: CommentItem[];
  wordscloud: string[];
  loadWordsCloudDone: boolean;
  song?: ReturnType<typeof extractFullInfo> | null;
  onClose(): void;
}

export default function CommentAnalysis({
  hotComments,
  wordscloud,
  loadWordsCloudDone,
  song,
  onClose,
}: Props) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const titlePager = useRef<React.ComponentRef<typeof Pager>>(null);
  const keyword = selectedIndex === null ? undefined : wordscloud[selectedIndex];
  const close = () => {
    if (selectedIndex === null) onClose();
    else setSelectedIndex(null);
  };
  const adjacentIndex = (index: number, direction: number) =>
    (index + direction + wordscloud.length) % wordscloud.length;

  return (
    <Modal
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <SafeAreaProvider style={styles.page}>
        <SafeAreaView style={styles.page} edges={['left', 'right', 'bottom']}>
          <HeaderBar
            title={
              wordscloud.length === 1
                ? (keyword ?? locales.COMMENT_KEYWORDS)
                : locales.COMMENT_KEYWORDS
            }
            bold
            goBack={close}
          />
          {!loadWordsCloudDone ? (
            <Spinkit />
          ) : (
            <ScrollView
              style={!keyword ? styles.page : styles.hidden}
              contentContainerStyle={styles.content}
            >
              {song && (
                <View style={styles.track}>
                  <Text style={styles.trackTitle}>{song.song}</Text>
                  <Text style={styles.artist}>{parseArtist(song.singer)}</Text>
                </View>
              )}
              {wordscloud.length ? (
                <View style={styles.keywords}>
                  {wordscloud.map((word, index) => (
                    <Pressable
                      accessibilityRole="button"
                      key={word}
                      onPress={() => setSelectedIndex(index)}
                      style={({pressed}) => [styles.keyword, pressed && styles.pressed]}
                    >
                      <Text style={styles.keywordText}>{word}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <Text style={styles.empty}>{locales.NO_COMMENT_KEYWORDS}</Text>
              )}
            </ScrollView>
          )}
          {keyword && selectedIndex !== null && (
            <>
              {wordscloud.length > 1 && (
                <Pager
                  ref={titlePager}
                  style={styles.pager}
                  initialPage={1}
                  onPageSelected={({nativeEvent: {position}}) => {
                    if (position === 1) return;
                    setSelectedIndex(adjacentIndex(selectedIndex, position - 1));
                    titlePager.current?.setPageWithoutAnimation(1);
                  }}
                >
                  {[-1, 0, 1].map((offset) => (
                    <View key={offset} style={styles.pagerPage}>
                      <Text numberOfLines={1} style={styles.pagerText}>
                        {wordscloud[adjacentIndex(selectedIndex, offset)]}
                      </Text>
                    </View>
                  ))}
                </Pager>
              )}
              <ScrollView key={keyword} style={styles.page} contentContainerStyle={styles.content}>
                {hotComments
                  .filter((item) => {
                    const text = isNeteaseComment(item) ? item.content : item.rootcommentcontent;
                    return text?.replace(/\s/g, '').includes(keyword);
                  })
                  .map((item, index) => {
                    const reply =
                      isNeteaseComment(item) && 'beReplied' in item
                        ? item.beReplied?.[0]
                        : undefined;
                    return (
                      <View key={index}>
                        <CommentBubble item={item} title={keyword} />
                        {reply && <CommentBubble item={reply} replied />}
                      </View>
                    );
                  })}
              </ScrollView>
            </>
          )}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: {flex: 1, backgroundColor: palette.background},
  hidden: {display: 'none'},
  content: {padding: 20, gap: 16},
  track: {gap: 4},
  trackTitle: {color: palette.text, fontSize: 24, fontWeight: '700'},
  artist: {color: palette.secondaryText, fontSize: 14},
  keywords: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  keyword: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: palette.surface,
  },
  pressed: {backgroundColor: palette.elevated},
  keywordText: {color: palette.text, fontSize: 15},
  empty: {color: palette.secondaryText, fontSize: 14},
  pager: {height: 64},
  pagerPage: {justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20},
  pagerText: {color: palette.accent, fontSize: 26, fontWeight: '700'},
});
