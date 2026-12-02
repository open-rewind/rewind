// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import type {MusicComment, QQMusicCatalog, SourceComments} from '@openrewind/music';
type Response = NonNullable<Awaited<ReturnType<QQMusicCatalog['song_comments']>>>;
type Item = NonNullable<Response['comment']>['commentlist'][number];
function format(item: Item): MusicComment {
  return {
    id: item.commentid != null ? String(item.commentid) : undefined,
    content: item.rootcommentcontent,
    author: item.nick,
    avatar: item.avatarurl,
    timestampMs: item.time * 1000,
  };
}
export function qqComments(
  catalog: (signal: AbortSignal) => Pick<QQMusicCatalog, 'song_comments'>,
): SourceComments {
  return {
    async list(track, {signal, cursor}) {
      const id = [track.catalogTrack?.songid, track.catalogTrack?.id, track.ref.trackId].find(
        (id) => id != null && /^[1-9]\d*$/.test(String(id)),
      );
      if (id == null) throw new Error('歌曲缺少 QQ 音乐评论标识');
      const page = Number(cursor ?? '0');
      if (!Number.isSafeInteger(page) || page < 0) throw new Error('QQ 音乐评论游标无效');
      const size = 10;
      const response = await catalog(signal).song_comments({
        songid: id,
        pagenum: page,
        pagesize: size,
      });
      if (response.code !== 0 || (response.subcode != null && response.subcode !== 0))
        throw new Error(
          response.message ||
            response.msg ||
            'QQ 音乐评论业务码 ' + (response.code || response.subcode),
        );
      if (!response.comment) throw new Error('QQ 音乐评论响应缺少列表');
      const {commentlist, commenttotal} = response.comment;
      return {
        items: commentlist.map(format),
        total: commenttotal,
        hot: response.hot_comment?.commentlist.map(format),
        cursor:
          commentlist.length &&
          (response.morecomment !== undefined
            ? response.morecomment > 0
            : page * size + commentlist.length < commenttotal)
            ? String(page + 1)
            : undefined,
      };
    },
  };
}
