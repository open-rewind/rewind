import {qqMessage} from './loginMessages';
test('QQ 登录消息保留账号字段和当前 Cookie，拒绝不完整网页消息', () => {
  const qq = {nickname: '用户', avatarUrl: 'https://avatar', cookies: 'test=value'};
  expect(qqMessage.parse(qq)).toEqual(qq);
  expect(qqMessage.safeParse({avatarUrl: 'https://avatar'}).success).toBe(false);
});
