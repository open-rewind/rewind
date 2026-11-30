import {useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {PageContainer} from '../shared/rewind-ui/components';
import locales from '../shared/rewind-ui/locales';
import {palette} from '../shared/rewind-ui/theme/constants';
import Subscriptions, {type SubscriptionKind} from './Subscriptions';
import type {OnlineProvider} from '../shared/catalog-ui/services/providers';
import type {Navigation, ScreenProps} from '../shared/rewind-ui/navigation/types';

const sourceNames = {netEase: locales.NETEASE_MUSIC, qqMusic: locales.QQ_MUSIC};
const kindNames = {artist: locales.ARTIST, album: locales.ALBUM};

export default function Favs({navigation}: ScreenProps<'Favs'>) {
  const [source, setSource] = useState<OnlineProvider>('netEase');
  const [kind, setKind] = useState<SubscriptionKind>('artist');
  const [query, setQuery] = useState('');
  const list = useRef<Subscriptions>(null);
  return (
    <PageContainer
      title={locales.FAVS}
      goBack={navigation.goBack}
      onTop={() => list.current?.onTop()}
      textInput
      onChangeText={setQuery}
      searchText={query}
    >
      <ChoiceRow<OnlineProvider>
        options={sourceNames}
        value={source}
        onSelect={setSource}
        primary
      />
      <ChoiceRow<SubscriptionKind> options={kindNames} value={kind} onSelect={setKind} />
      <FavoriteList ref={list} source={source} kind={kind} query={query} navigation={navigation} />
    </PageContainer>
  );
}

export function FavoriteAlbums({
  navigation,
  columns,
  initialSource = 'netEase',
}: {
  navigation: Navigation;
  columns: number;
  initialSource?: OnlineProvider;
}) {
  const [source, setSource] = useState<OnlineProvider>(initialSource);
  return (
    <>
      <ChoiceRow<OnlineProvider>
        options={sourceNames}
        value={source}
        onSelect={setSource}
        primary
      />
      <FavoriteList source={source} kind="album" navigation={navigation} columns={columns} />
    </>
  );
}

export function FavoritePreview({
  source,
  navigation,
}: {
  source: OnlineProvider;
  navigation: Navigation;
}) {
  return (
    <FavoriteList
      source={source}
      kind="album"
      navigation={navigation}
      openShelf={() => navigation.navigate('LibraryAlbums', {source})}
    />
  );
}

function FavoriteList({
  source,
  kind,
  query = '',
  columns,
  navigation,
  ref,
  openShelf,
}: {
  source: OnlineProvider;
  kind: SubscriptionKind;
  query?: string;
  columns?: number;
  navigation: Navigation;
  ref?: React.Ref<Subscriptions>;
  openShelf?(): void;
}) {
  return (
    <Subscriptions
      ref={ref}
      key={source + kind}
      api={source}
      sourceName={sourceNames[source]}
      kind={kind}
      query={query}
      columns={columns}
      openShelf={openShelf}
      onOpen={(item) =>
        navigation.navigate(kind === 'artist' ? 'ArtistPage' : 'AlbumPage', {item, api: source})
      }
      onAccount={() => navigation.navigate(source === 'netEase' ? 'NeteaseLogin' : 'QQMusicLogin')}
    />
  );
}

export function ChoiceRow<K extends string>({
  options,
  value,
  onSelect,
  primary,
}: {
  options: Record<K, string>;
  value: K;
  onSelect(value: K): void;
  primary?: boolean;
}) {
  return (
    <View style={[styles.choices, primary && styles.sources]}>
      {(Object.keys(options) as K[]).map((key) => {
        const selected = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{selected}}
            accessibilityLabel={options[key]}
            onPress={() => onSelect(key)}
            style={({pressed}) => [
              styles.choice,
              primary && styles.source,
              selected && (primary ? styles.selectedSource : styles.selectedKind),
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[styles.label, selected && (primary ? styles.sourceText : styles.kindText)]}
            >
              {options[key]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  choices: {flexDirection: 'row', marginHorizontal: 20, gap: 8},
  sources: {marginTop: 12},
  choice: {minHeight: 48, flex: 1, alignItems: 'center', justifyContent: 'center', padding: 6},
  source: {backgroundColor: palette.surface, borderRadius: 12},
  selectedSource: {backgroundColor: palette.accent},
  selectedKind: {borderBottomWidth: 2, borderBottomColor: palette.accent},
  label: {color: palette.secondaryText, fontSize: 15, textAlign: 'center'},
  sourceText: {color: palette.onAccent, fontWeight: '700'},
  kindText: {color: palette.accent, fontWeight: '700'},
  pressed: {opacity: 0.7},
});
