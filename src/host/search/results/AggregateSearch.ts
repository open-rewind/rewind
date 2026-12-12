import type {MusicSource, Track} from '@openrewind/music';

export interface SearchGroup {
  readonly source: MusicSource;
  readonly tracks: readonly Track[];
  readonly loading: boolean;
  readonly cursor?: string;
  readonly error?: unknown;
}
interface RequestGroup {
  state: SearchGroup;
  request?: AbortController;
}

export function rankSearchMatches(query: string, groups: readonly SearchGroup[]) {
  const normalized = (value: string) => value.normalize('NFKC').trim().toLowerCase();
  const keyword = normalized(query).replace(/\s+/g, ' ');
  const score = (track: Track) => {
    const title = normalized(track.title);
    const artists = track.artists.map(normalized);
    if (
      artists.some((artist) => keyword === `${title} ${artist}` || keyword === `${artist} ${title}`)
    )
      return 4;
    if (title === keyword) return 3;
    if (artists.includes(keyword)) return 2;
    return title.startsWith(keyword) ? 1 : 0;
  };
  return groups
    .flatMap(({tracks}) => tracks.map((track) => ({track, score: score(track)})))
    .filter((result) => result.score > 0)
    .sort((left, right) => right.score - left.score)
    .slice(0, 5)
    .map(({track}) => track);
}

/** 各音源独立分页；撤回音源、改词或关闭页面后丢弃晚到结果。 */
export class AggregateSearch {
  constructor(private readonly requestPermission = false) {}
  private query = '';
  private groups = new Map<string, RequestGroup>();
  private state: readonly SearchGroup[] = [];
  private listeners = new Set<() => void>();
  private pending: (() => Promise<void>)[] = [];
  private running = 0;

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish() {
    this.state = [...this.groups.values()].map(({state}) => state);
    for (const listener of this.listeners) listener();
  }
  update(query: string, sources: readonly MusicSource[]) {
    for (const [id, group] of this.groups) {
      if (query !== this.query || !sources.includes(group.state.source)) {
        group.request?.abort();
        this.groups.delete(id);
      }
    }
    this.query = query;
    for (const source of sources) {
      if (!this.groups.has(source.id)) {
        this.groups.set(source.id, {state: {source, tracks: [], loading: false}});
        if (query) this.load(source.id);
      }
    }
    this.publish();
  }
  load = (sourceId: string) => {
    const group = this.groups.get(sourceId);
    if (!group || group.request || !this.query) return;
    const request = new AbortController();
    group.request = request;
    const query = this.query;
    const {source, cursor} = group.state;
    group.state = {...group.state, loading: true, error: undefined};
    this.publish();
    this.pending.push(async () => {
      if (request.signal.aborted) return;
      try {
        const result = await source.search(query, {
          signal: request.signal,
          cursor,
          requestPermission: this.requestPermission,
        });
        if (request.signal.aborted) return;
        const tracks = new Map(
          group.state.tracks.map((track) => [JSON.stringify(track.ref), track]),
        );
        for (const track of result.tracks) tracks.set(JSON.stringify(track.ref), track);
        group.state = {source, tracks: [...tracks.values()], cursor: result.cursor, loading: false};
      } catch (error) {
        if (request.signal.aborted) return;
        group.state = {...group.state, loading: false, error};
      } finally {
        if (!request.signal.aborted) {
          group.request = undefined;
          this.publish();
        }
      }
    });
    this.drain();
  };
  private drain() {
    while (this.running < 4 && this.pending.length) {
      const task = this.pending.shift()!;
      this.running++;
      void task().finally(() => {
        this.running--;
        this.drain();
      });
    }
  }
  dispose() {
    for (const group of this.groups.values()) group.request?.abort();
    this.pending = [];
    this.groups.clear();
    this.listeners.clear();
  }
}
