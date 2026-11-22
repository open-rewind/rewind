import * as z from 'zod/mini';
export const qqMessage = z.looseObject({
  nickname: z.string(),
  avatarUrl: z.string(),
  cookies: z.string(),
});
export type QQMessage = z.output<typeof qqMessage>;
