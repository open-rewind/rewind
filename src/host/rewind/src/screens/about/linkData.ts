import icons from '../../../../shared/rewind-ui/theme/icons';
import * as endpoints from '../../../../shared/catalog-ui/services/endpoints';
const qqAvatarUrl = (qq: string) => `https://q1.qlogo.cn/g?b=qq&nk=${qq}&s=640`;
const r = {
  persons: [
    {
      name: '鲸落',
      avatarUrl: qqAvatarUrl('1737787988'),
    },
    {
      name: '一头麋鹿',
      avatarUrl: qqAvatarUrl('1287976625'),
    },
    {
      name: 'Kuss',
      avatarUrl: qqAvatarUrl('2360314753'),
    },
  ],
  sites: [
    {
      name: '回听首页',
      url: endpoints.HOST_PAGE,
      icon: icons.WEB,
    },
    {
      name: '倒带反馈群',
      url: 'https://t.me/Rewind_Group',
      icon: icons.CHAT_OUTLINE,
    },
    {
      name: '倒带公告牌',
      url: 'https://t.me/Rewind_News',
      icon: icons.BELL_OUTLINE,
    },
  ],
};
export default r;
