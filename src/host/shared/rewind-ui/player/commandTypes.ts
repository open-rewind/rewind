import type {PlaybackCommand} from './types';

export interface PlaybackEvents {
  Player: PlaybackCommand;
  PlayerClose: undefined;
  CloseTimerEvent: number;
  HidePlayer: {hide: boolean};
  QueueInserted: string;
}
