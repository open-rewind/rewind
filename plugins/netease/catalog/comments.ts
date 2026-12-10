import {NeteaseResponses} from '@openrewind/music/catalog';
import type {NeteaseHttp} from './http';
import type {CatalogTrackId as TrackId} from '@openrewind/music';

export function createComments(http: NeteaseHttp) {
  const {responses} = NeteaseResponses;
  interface CommentRequest {
    id: TrackId;
    limit?: number;
    offset?: number;
  }
  const comment = function ({id, limit = 30, offset}: CommentRequest) {
    if (id) {
      const query = `offset=${offset === undefined ? 0 : offset}&limit=${limit}`;
      return http.request(responses.comment, `/api/v1/resource/comments/R_SO_4_${id}`, query);
    }
  };
  const comment_radio = function ({id, limit = 30, offset}: CommentRequest) {
    const query = `offset=${offset === undefined ? 0 : offset}&limit=${limit}`;
    return http.request(responses.comment_radio, `/api/v1/resource/comments/A_DJ_1_${id}`, query);
  };
  const comment_add = function ({id, text, radio}: {id: TrackId; text: string; radio?: boolean}) {
    const timestamp = Math.round(Date.now());
    const body = {
      threadId: (radio ? 'A_DJ_1_' : 'R_SO_4_') + id,
      content: text,
      csrf_token: '',
    };
    return http.cryptoRequest(
      responses.comment_add,
      `/weapi/resource/comments/add/?csrf_token=&timestamp=${timestamp}`,
      body,
    );
  };

  const comment_like = ({
    id,
    cid,
    liked,
    radio,
  }: {
    id: TrackId;
    cid: string;
    liked: boolean;
    radio: boolean;
  }) =>
    http.cryptoRequest(responses.like, '/weapi/v1/comment/' + (liked ? 'like' : 'unlike'), {
      threadId: (radio ? 'A_DJ_1_' : 'R_SO_4_') + id,
      cid,
    });

  return {comment, comment_radio, comment_add, comment_like};
}
