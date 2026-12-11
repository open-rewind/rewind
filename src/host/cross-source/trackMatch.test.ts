import {findMatchingTrack, matchingRecordings} from './trackMatch';
test('匹配同时核对名称、歌手、版本与时长，不能回退搜索首项', () => {
  const source = {name: 'Hello', ar: [{name: 'Adele'}], dt: 295000};
  const live = {name: 'Hello (Live)', singer: [{name: 'Adele'}], interval: 295};
  const cover = {name: 'Hello', singer: [{name: '其他歌手'}], interval: 295};
  const short = {name: 'Hello', singer: [{name: 'Adele'}], interval: 180};
  const correct = {name: 'HELLO', singer: [{name: 'Adele'}], interval: 294};
  expect(findMatchingTrack(source, [live, cover, short, correct])).toBe(correct);
  expect(findMatchingTrack(source, [live, cover, short])).toBeUndefined();
  expect(findMatchingTrack({name: 'Hello'}, [correct])).toBeUndefined();
});

test('跨源候选按同源、专辑与秒级时长去重并保留最接近版本', () => {
  const track = {
    ref: {sourceId: 'org.openrewind.netease', trackId: '1'},
    title: '荒野',
    artists: ['王玉萌'],
    album: '荒野',
    durationMs: 216400,
  };
  const matches = matchingRecordings(track, [
    {
      ref: {sourceId: 'org.openrewind.qqmusic', trackId: 'a'},
      title: '荒野',
      artists: ['王玉萌'],
      album: '荒野',
      durationMs: 215200,
    },
    {
      ref: {sourceId: 'org.openrewind.qqmusic', trackId: 'b'},
      title: '荒野',
      artists: ['王玉萌'],
      album: '荒野',
      durationMs: 215400,
    },
    {
      ref: {sourceId: 'org.openrewind.qqmusic', trackId: 'c'},
      title: '荒野',
      artists: ['王玉萌'],
      album: '荒野 (特别版)',
      durationMs: 216000,
    },
  ]);
  expect(matches.map(({ref}) => ref.trackId)).toEqual(['b', 'c']);
});
