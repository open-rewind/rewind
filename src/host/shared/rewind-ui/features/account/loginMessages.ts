import * as z from 'zod/mini';
export const qqMessage = z.looseObject({
  nickname: z.optional(z.string()),
  avatarUrl: z.optional(z.string()),
  cookies: z.string(),
});
export type QQMessage = z.output<typeof qqMessage>;
