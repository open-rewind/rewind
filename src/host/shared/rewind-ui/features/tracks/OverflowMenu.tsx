import ActionMenu from '../../components/ActionMenu';
import Icon from '../../components/Icon';
import icons from '../../theme/icons';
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
  iconColor,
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
  iconColor?: string;
  extra?: {title: string; icon: string; run(): void; confirmation?: string};
}) {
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
    <ActionMenu
      label={locales.MORE_ACTIONS}
      actions={actions.flatMap((action) => (action?.run ? [{...action, run: action.run}] : []))}
    >
      <Icon name={icons.DOTS_VERTICAL} size={23} color={iconColor} />
    </ActionMenu>
  );
}
