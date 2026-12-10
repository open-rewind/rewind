// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicComment, NeteaseCatalog, SourceComments} from '@openrewind/music';

type Item = NonNullable<
  NonNullable<Awaited<ReturnType<NeteaseCatalog['comment']>>>['comments']
>[number];
function formatAuthor({user}: Pick<Item, 'user'>) {
  return {
    author: user.nickname,
    avatar: user.avatarUrl ? user.avatarUrl + '?param=100y100' : undefined,
    authorPage:
      user.userId == null
        ? undefined
        : {
            id: 'UserPage',
            params: {
              sourceId: 'org.openrewind.netease',
              id: String(user.userId),
              title: user.nickname,
              artwork: user.avatarUrl,
            },
          },
  };
}
function format(item: Item): MusicComment {
  return {
    id: String(item.commentId),
    content: item.content,
    timestampMs: item.time,
    liked: item.liked,
    likes: item.likedCount,
    ...formatAuthor(item),
    replies: item.beReplied?.map((reply) => ({
      content: reply.content ?? '评论内容不可用',
      ...formatAuthor(reply),
    })),
  };
}

export function neteaseComments(catalog: (signal: AbortSignal) => NeteaseCatalog): SourceComments {
  return {
    maxLength: 140,
    async list(track, {signal, cursor}) {
      const radio = track.catalogTrack?.rid;
      const id = radio || track.ref.trackId;
      const offset = Number(cursor ?? '0');
      if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('网易云评论游标无效');
      const api = catalog(signal);
      const response = await (radio ? api.comment_radio({id, offset}) : api.comment({id, offset}));
      if (!response) throw new Error('网易云评论响应无效');
      if (response.code !== 200)
        throw new Error(response.message || response.msg || '网易云评论业务码 ' + response.code);
      if (!response.comments || response.total == null)
        throw new Error('网易云评论响应缺少列表或总数');
      const {comments, total} = response;
      const next = offset + comments.length;
      const hot = !cursor && !radio ? (response.hotComments ?? []) : [];
      return {
        items: comments.map(format),
        hot: hot.map(format),
        total,
        cursor: comments.length && (response.more ?? next < total) ? String(next) : undefined,
        webUrl:
          'https://music.163.com/#/' +
          (radio ? 'program' : 'song') +
          '?id=' +
          encodeURIComponent(id),
      };
    },
    async post(track, text, {signal}) {
      const radio = track.catalogTrack?.rid;
      const result = await catalog(signal).comment_add({
        id: radio || track.ref.trackId,
        text,
        radio: !!radio,
      });
      if (result.code !== 200 || !result.comment)
        throw new Error(
          result.message || result.msg || '网易云发送评论失败（' + result.code + '）',
        );
      return format(result.comment);
    },
    async setLiked(track, cid, liked, {signal}) {
      const radio = track.catalogTrack?.rid;
      const result = await catalog(signal).comment_like({
        id: radio || track.ref.trackId,
        cid,
        liked,
        radio: !!radio,
      });
      if (result.code !== 200)
        throw new Error(result.message || result.msg || '评论点赞失败（' + result.code + '）');
    },
  };
}
