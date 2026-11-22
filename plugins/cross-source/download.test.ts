import assert from 'node:assert/strict';
import type {TrackId} from '../shared/catalog-ui/services/track';
import {resolveDownload} from './download';
test('QQ 备用请求报错后仍尝试网易云同长度替代歌曲', async () => {
  const source = {
    id: 1,
    name: '歌曲',
    ar: [
      {
        name: '歌手',
      },
    ],
    dt: 3000,
  };
  const calls: (TrackId | undefined)[] = [];
  const resolver = resolveDownload(
    {
      search: async () => ({
        code: 200,
        result: {
          songs: [
            source,
            {
              ...source,
              id: 2,
            },
          ],
        },
      }),
      freeMusicUrl: async ({id}) => {
        calls.push(id);
        return {
          code: 200,
          data: [
            {
              url: 'https://audio/2',
            },
          ],
        };
      },
    },
    {
      searchSong: async () => {
        throw new Error('QQ 搜索失败');
      },
      getMusicUrl: async () => {
        throw new Error('意外取流');
      },
    },
  );
  assert.equal(await resolver(source, 'netEase'), 'https://audio/2');
  assert.deepEqual(calls, [2]);
});
test('所有备用来源失败时保留 QQ 和网易云错误', async () => {
  const resolver = resolveDownload(
    {
      search: async () => ({
        code: -460,
      }),
      freeMusicUrl: async () => {
        throw new Error('意外取流');
      },
    },
    {
      searchSong: async () => {
        throw new Error('QQ HTTP 503');
      },
      getMusicUrl: async () => {
        throw new Error('意外取流');
      },
    },
  );
  await assert.rejects(
    resolver(
      {
        id: 1,
        name: '歌曲',
      },
      'netEase',
    ),
    /503.*-460/,
  );
});
