import {StyleSheet, Text, View} from 'react-native';
import {Menu, MenuOption, MenuOptions, MenuTrigger} from 'react-native-popup-menu';
import Icon from '../../components/Icon';
import icons from '../../theme/icons';
import {useDisplayColors} from '../../theme/useDisplayColors';
import locales from '../../locales';

export default function OverflowMenu({
  onWebview,
  onOpenUrl,
  onCopy,
  onShare,
  followed,
  onLike,
  onInsertNext,
  favoriteSource,
  extra,
}: {
  onWebview?(): void;
  onOpenUrl?(): void;
  onCopy?(): void;
  onShare?(): void;
  followed: boolean;
  onLike?(): void;
  onInsertNext?(): void;
  favoriteSource?: string;
  extra?: {title: string; icon: string; run(): void};
}) {
  const colors = useDisplayColors();
  const actions = [
    extra,
    {title: locales.ADD_TO_QUEUE, icon: icons.PLAYLIST_PLUS, run: onInsertNext},
    {
      title: favoriteSource
        ? (followed ? locales.UNFAVORITE : locales.FAVS) + ' · ' + favoriteSource
        : followed
          ? locales.UNFAVORITE
          : locales.FAVS,
      icon: followed ? icons.HEART : icons.HEART_OUTLINE,
      run: onLike,
    },
    {title: locales.SHARE, icon: icons.SHARE_VARIANT_OUTLINE, run: onShare},
    {title: locales.COPY_NAME, icon: icons.CONTENT_COPY, run: onCopy},
    {title: locales.OPEN_WEB_PAGE, icon: icons.WEB, run: onWebview},
    {title: locales.OPEN_IN_BROWSER, icon: icons.LINK_VARIANT, run: onOpenUrl},
  ];
  return (
    <Menu>
      <MenuTrigger
        accessibilityRole="button"
        accessibilityLabel={locales.MORE_ACTIONS}
        customStyles={{triggerWrapper: styles.trigger}}
      >
        <Icon name={icons.DOTS_VERTICAL} size={23} />
      </MenuTrigger>
      <MenuOptions
        customStyles={{optionsContainer: [styles.menu, {backgroundColor: colors.elevated}]}}
      >
        {actions.map(
          (action) =>
            action?.run && (
              <MenuOption
                key={action.title}
                onSelect={action.run}
                accessibilityRole="button"
                accessibilityLabel={action.title}
              >
                <View style={styles.row}>
                  <Icon name={action.icon} size={20} />
                  <Text style={[styles.title, {color: colors.text}]}>{action.title}</Text>
                </View>
              </MenuOption>
            ),
        )}
      </MenuOptions>
    </Menu>
  );
}
const styles = StyleSheet.create({
  trigger: {minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center'},
  menu: {minWidth: 200, borderRadius: 14, padding: 4},
  row: {flexDirection: 'row', minHeight: 40, alignItems: 'center', paddingHorizontal: 8, gap: 12},
  title: {flexShrink: 1, fontSize: 15},
});
