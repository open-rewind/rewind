import assert from 'node:assert/strict';
import parseLyric from './parseLyric';
test('零秒歌词、十分钟时间与不同小数精度保持正确时间', () => {
  const lines = parseLyric(
    '[ar:歌手]\r\n[10:01.2]结尾\r\n[00:00.00]开头\r\n[00:09.01]第二行\r\n[00:10.123]第三行',
  );
  assert.deepEqual(
    lines.map(({total, txt}) => ({
      total,
      txt,
    })),
    [
      {
        total: 0,
        txt: '开头',
      },
      {
        total: 9.01,
        txt: '第二行',
      },
      {
        total: 10.123,
        txt: '第三行',
      },
      {
        total: 601.2,
        txt: '结尾',
      },
    ],
  );
  assert.deepEqual([lines[3].min, lines[3].sec, lines[3].ms], [10, 1, 200]);
});
test('一行多个时间标签展开为可同步的独立歌词行', () => {
  assert.deepEqual(
    parseLyric('[00:30.000][00:09.010][01:05.5] 重复歌词').map(({total, txt}) => [total, txt]),
    [
      [9.01, '重复歌词'],
      [30, '重复歌词'],
      [65.5, '重复歌词'],
    ],
  );
});
test('元信息与无时间内容不会伪造为同步歌词', () => {
  assert.deepEqual(parseLyric('[ti:标题]\n[ar:歌手]\n未标记时间的内容\n[00:12.00]  '), []);
  assert.deepEqual(parseLyric(''), []);
});

test.each([
  '[1000,600](1000,200,0)明(1200,400,0)天',
  '[1000,600]明(1000,200)天(1200,400)',
  '[00:01.00]<00:01.00>明<00:01.20>天<00:01.60>',
  '[1000,600]<0,200,0>明<200,400,0>天',
  '<tt xmlns="http://www.w3.org/ns/ttml"><body><div><p begin="1s" end="1.6s"><span begin="1s" end="1.2s">明</span><span begin="1.2s" end="1.6s">天</span></p></div></body></tt>',
])('逐字时间和文本统一为绝对毫秒 %s', (text) => {
  expect(parseLyric(text)).toMatchObject([
    {
      txt: '明天',
      total: 1,
      words: [
        {text: '明', startMs: 1000, endMs: 1200},
        {text: '天', startMs: 1200, endMs: 1600},
      ],
    },
  ]);
});

test('逐字时间随行偏移，保留词间空格', () => {
  const [row] = parseLyric('[offset:100]\n[00:01.00]<00:01.00>One <00:01.50>day<00:02.00>');
  expect(row.total).toBe(0.9);
  expect(row.words?.[0].startMs).toBe(900);
  expect(row.words?.map((word) => word.text).join('')).toBe('One day');
});
