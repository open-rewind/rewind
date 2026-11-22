import {storage} from './index';
import {getContext} from '../runtime';
import {toTrack} from '../../catalog-ui/services/cordisTracks';
import keys from './keys';
import type {Provider} from '../../catalog-ui/services/providers';
import type {TrackFields} from '../../catalog-ui/services/track';
import type {SearchHistoryEntry} from './models';
import type {ListeningHistory} from '@openrewind/music';

export function getHistory(): ListeningHistory | undefined {
  return getContext().get('history');
}

export function requireHistory(): ListeningHistory {
  const history = getHistory();
  if (!history) throw new Error('最近播放服务未启用');
  return history;
}

let writes = Promise.resolve();
function update<T>(key: string, empty: T, transform: (value: T) => T) {
  const write = async () => {
    let value;
    try {
      value = await storage.load<T>({key});
    } catch (error) {
      if (!(error instanceof Error && error.name === 'NotFoundError')) throw error;
      value = empty;
    }
    await storage.save({key, data: transform(value)});
  };
  writes = writes.then(write, write);
  return writes;
}

export function cleanedData<T extends TrackFields>(tracks: T[], song: T, api: Provider) {
  const identity = (item: T) => JSON.stringify(toTrack(item, api).ref);
  return [song, ...tracks.filter((item) => identity(item) !== identity(song))];
}

export function musicHistory(song: TrackFields | null, api: Provider) {
  if (!song) return Promise.resolve();
  return requireHistory().record(toTrack(song, api));
}

export function searchHistory(text: string, api: Provider) {
  return update<SearchHistoryEntry[]>(keys.searchHistory, [], (previous) => [
    {text, api},
    ...previous.filter((item) => item.text !== text),
  ]);
}
