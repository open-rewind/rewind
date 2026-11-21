// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
export interface SourceManifest {
  readonly id: string;
  readonly role?: 'source' | 'queue' | 'engine' | 'player' | 'playlist';
  readonly component?: 'media3' | 'player-controls' | 'local-playlists';
  readonly name: string;
  readonly version: string;
  readonly updateRepository?: string;
  readonly requires?: readonly string[];
  readonly migrationSignerSha256?: string;
  readonly pages?: readonly {id: string; title: string; view: 'search' | 'library' | 'account'}[];
  readonly apiVersion: 1;
  readonly permissions: {
    readonly mediaHosts: readonly string[];
    readonly requestHosts?: readonly string[];
    readonly storage?: boolean;
    readonly session?: boolean;
    readonly references?: boolean;
    readonly localAudio?: boolean;
  };
}

export interface ExtensionManifest {
  readonly id: string;
  readonly role: 'extension';
  readonly name: string;
  readonly version: string;
  readonly updateRepository?: string;
  readonly apiVersion: 2;
  readonly requires?: never;
  readonly permissions: Pick<SourceManifest['permissions'], 'storage' | 'requestHosts'> & {
    readonly mediaHosts: readonly [];
    readonly references?: never;
    readonly session?: never;
    readonly localAudio?: never;
  };
  readonly pages: readonly ExtensionPageDeclaration[];
  readonly contributes?: readonly PageSlotAction[];
  /** 加载此扩展所需的指定页面插槽。 */
  readonly requiresSlots?: readonly PageSlotAddress[];
}

export interface ExtensionPageDeclaration {
  readonly id: string;
  readonly title: string;
  /** 设为 false 时，页面可由同一扩展的列表导航打开。 */
  readonly entry?: boolean;
  readonly actions?: readonly string[];
  /** 字符串声明沿用第 1 版插槽。 */
  readonly slots?: readonly (string | PageSlotDeclaration)[];
}

export interface PageSlotDeclaration {
  readonly id: string;
  readonly version: number;
}

export interface PageSlotAddress {
  readonly pluginId: string;
  readonly pageId: string;
  readonly slotId: string;
  /** 插槽契约的大版本。省略时请求第 1 版。 */
  readonly version?: number;
}

export interface PageSlotAction {
  readonly target: PageSlotAddress;
  readonly id: string;
  readonly title: string;
}

export interface ExtensionView {
  text: string;
  actions?: readonly {id: string; title: string}[];
  sections?: readonly ExtensionSection[];
}

export interface ExtensionSection {
  id: string;
  title: string;
  links: readonly ExtensionPageLink[];
}

export interface ExtensionPageLink {
  id: string;
  title: string;
  pageId: string;
}

export interface ExtensionHost {
  get(url: string): ReturnType<SourceHost['get']>;
  readonly storage: SourceHost['storage'];
}

/** 宿主在独立上下文中打开页面和分发动作。两次调用之间可通过已授权存储共享状态。 */
export interface ExtensionPlugin {
  page(pageId: string, host: ExtensionHost): ExtensionView | Promise<ExtensionView>;
  action?(
    input: {pageId: string; actionId: string},
    host: ExtensionHost,
  ): ExtensionView | Promise<ExtensionView>;
  slotAction?(actionId: string, host: ExtensionHost): string | Promise<string>;
}

export type PluginManifest = SourceManifest | ExtensionManifest;

export interface SourceTrack {
  id: string;
  title: string;
  artists: string[];
  album?: string;
  durationMs?: number;
}

export interface SourcePage {
  tracks: SourceTrack[];
  cursor?: string;
}

export interface SourceHost {
  readonly localAudio: {search(query: string, cursor?: string): SourcePage};
  /** 默认匿名请求。传入 {session: true} 需要会话授权，Cookie 由宿主按插件和主机管理。 */
  get(url: string, options?: {session?: boolean}): Promise<{status: number; text: string}>;
  readonly storage: PluginStorage<string | null>;
  readonly session: PluginStorage<string | null>;
  readonly references: PluginStorage<readonly {plugin: string; id: string}[]>;
}

export interface PluginStorage<T> {
  get(key: string): T;
  set(key: string, value: NonNullable<T>): void;
  delete(key: string): void;
}

/** 每次调用有独立执行上下文。切歌或取消请求时宿主可终止该次执行。 */
export interface MusicSource {
  account?(
    action: 'status' | 'begin' | 'poll',
    key: string | undefined,
    host: SourceHost,
  ): SourceAccount | Promise<SourceAccount>;
  search(
    query: string,
    cursor: string | undefined,
    host: SourceHost,
  ): SourcePage | Promise<SourcePage>;
  resolve(id: string, highQuality: boolean, host: SourceHost): string | Promise<string>;
}

export type SourceAccount =
  | {state: 'signedOut' | 'authorized' | 'confirm' | 'expired'}
  | {state: 'waiting'; key?: string; url?: string};

/** 返回所有下标的排列。队列可读取曲目标识，播放资源由宿主交给引擎。 */
export interface QueuePlugin {
  order(
    input: {
      keys: readonly string[];
      mode: 'list' | 'circulate' | 'random';
      random: readonly number[];
    },
    host: Pick<SourceHost, 'storage' | 'references'>,
  ): number[];
}
