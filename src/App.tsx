import {toast} from './native/toast';
import React from 'react';
import {StatusBar} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {MenuProvider} from 'react-native-popup-menu';
import {mergeSettings} from './settings/merge';
import {storage} from './storage';
import * as modals from './modals';
import {defaultSettings} from './settings/defaults';
import names from './events/names';
import {emitter} from './events';
import keys from './storage/keys';
import Player from './player';
import installErrorHandler from './bootstrap/errors';
import {extractKeyValue} from './utils';
import navigationBar from './native/navigationBar';
import orientation from './native/orientation';
import permissions from './native/permissions';
import lastQueue from './storage/lastQueue';
import update from './services/update';
import Navigation from './navigation';
import type {Settings} from './settings/defaults';
import type {QueueSnapshot, QueueUpdate, PlayerProps} from './player/types';
import type {Subscription} from './events/Emitter';
import {errorMessage} from './utils/types';
import {MotionProvider} from './theme/motion';
import type {HostComponents} from './plugins/components';
import Shell from './plugins/Shell';
interface State {
  displayNowPlaying: boolean;
  playerInfo: QueueSnapshot;
  lyric: PlayerProps['lyric'];
  hasTrans: boolean;
  checkPermissionDone: boolean;
  settings: Settings;
  bottomPaddingValue: number;
}

export default class App extends React.PureComponent<{components?: HostComponents}, State> {
  bottomPaddingSubscription!: Subscription;
  settingsSubscription!: Subscription;
  settingsLoaded = false;
  state: State = {
    displayNowPlaying: false,
    playerInfo: {
      tracks: [],
      songItem: null,
      songItemInfo: {singer: null, song: null},
      playingIndex: null,
      api: null,
    },
    lyric: null,
    hasTrans: false,
    checkPermissionDone: false,
    settings: extractKeyValue(defaultSettings, 'on'),
    bottomPaddingValue: 0,
  };

  componentDidMount() {
    this.bottomPaddingSubscription = emitter.addListener(
      names.BottomPaddingChange,
      (bottomPaddingValue) => {
        this.setState({bottomPaddingValue});
      },
    );
    this.settingsSubscription = emitter.addListener(names.SettingsChanged, this.loadSettings);
    installErrorHandler();
    this.initialize();
  }

  componentWillUnmount() {
    this.bottomPaddingSubscription.remove();
    this.settingsSubscription.remove();
  }

  initialize = async () => {
    try {
      await permissions.checkPermission();
      orientation.lockToPortrait();
      navigationBar.transparentStatusBar();
      this.setState({checkPermissionDone: true}, this.loadSettings);
      update.onlyCheck();
    } catch (error) {
      toast('初始化失败：' + errorMessage(error));
    }
  };

  setPlayerData = (updateQueue: QueueUpdate, onCommitted?: (queue: QueueSnapshot) => void) => {
    this.setState(
      (state) => {
        const changes =
          typeof updateQueue === 'function' ? updateQueue(state.playerInfo) : updateQueue;
        return {playerInfo: {...state.playerInfo, ...changes}};
      },
      () => onCommitted?.(this.state.playerInfo),
    );
  };

  loadSettings = async () => {
    try {
      let saved;
      try {
        saved = await storage.load({key: keys.settings});
      } catch (error) {
        if (!(error instanceof Error && error.name === 'NotFoundError')) throw error;
        saved = defaultSettings;
        await storage.save({key: keys.settings, data: saved});
      }
      const settings: typeof defaultSettings = mergeSettings(saved, defaultSettings);
      const firstLoad = !this.settingsLoaded;
      this.settingsLoaded = true;
      this.setState(
        {
          settings: extractKeyValue(settings, 'on'),
          bottomPaddingValue: settings.bottomPadding.subtitle,
        },
        () => {
          if (
            firstLoad &&
            this.props.components?.queue &&
            this.props.components.engine &&
            settings.autoLoadLastPlayedTracks.on
          ) {
            lastQueue.emit().catch((error) => toast('恢复播放队列失败：' + error.message));
          }
        },
      );
      emitter.emit(names.SetHomeState, {autoSetPlaylistOrder: settings.autoSetPlaylistOrder.on});
    } catch (error) {
      toast('读取设置失败：' + errorMessage(error));
    }
  };

  setDisplayNowPlaying = (displayNowPlaying: boolean) => this.setState({displayNowPlaying});
  setLyric: PlayerProps['setLyric'] = (lyric, hasTrans) => this.setState({lyric, hasTrans});

  render() {
    const {
      settings,
      displayNowPlaying,
      playerInfo,
      lyric,
      hasTrans,
      checkPermissionDone,
      bottomPaddingValue,
    } = this.state;
    if (!checkPermissionDone) return null;
    return (
      <MotionProvider>
        <MenuProvider backHandler>
          <SafeAreaProvider style={{flex: 1}}>
            <StatusBar hidden={settings.hideStatusBar} />
            {this.props.components?.player ? (
              <Navigation
                key={this.props.components.playlist}
                animationEnabled={!settings.disabledRouterTransition}
                statusBarHidden={settings.hideStatusBar}
              />
            ) : (
              <Shell />
            )}
            {this.props.components?.queue && this.props.components.engine && (
              <Player
                showControls={Boolean(this.props.components.player)}
                {...playerInfo}
                lyric={lyric}
                hasTrans={hasTrans}
                settings={settings}
                bottomPaddingValue={bottomPaddingValue}
                setPlayerData={this.setPlayerData}
                setDisplayNowPlaying={this.setDisplayNowPlaying}
                setLyric={this.setLyric}
              />
            )}
            <modals.LongPressModal />
            <modals.DetailModal
              cloneThroughLinking={settings.cloneThroughLinking}
              isRound={settings.isRound}
            />
            {this.props.components?.playlist && <modals.CollectModal />}
            {playerInfo.api !== null && playerInfo.playingIndex !== null && (
              <modals.NowPlayingModal
                api={playerInfo.api}
                data={playerInfo.tracks}
                songItem={playerInfo.songItem}
                index={playerInfo.playingIndex}
                setDisplayNowPlaying={this.setDisplayNowPlaying}
                show={displayNowPlaying}
                isRound={settings.isRound}
              />
            )}
            <modals.SavePicModal />
            <modals.ChangePlaylistModal songItem={playerInfo.songItem} />
          </SafeAreaProvider>
        </MenuProvider>
      </MotionProvider>
    );
  }
}
