import createEmitter from '../events/Emitter';
import type {ModalEvents, TrackDetails} from './types';
import {getApi} from '../../catalog-ui/services/trackFields';

export let modalEvents = createEmitter<ModalEvents>();

export function bindModalEvents(events: typeof modalEvents) {
  const previous = modalEvents;
  modalEvents = events;
  return () => {
    modalEvents = previous;
  };
}

export function subscribeModal<K extends keyof ModalEvents>(
  name: K,
  listener: (payload: ModalEvents[K]) => void,
) {
  return modalEvents.addListener(name, listener);
}

export function showTrackDetails({
  api,
  ...details
}: Omit<TrackDetails, 'api'> & {api?: TrackDetails['api']}) {
  modalEvents.emit('DetailModal', {...details, api: getApi(details.song, api)});
}

export function showTrackActions(track: ModalEvents['LongPressModal']) {
  modalEvents.emit('LongPressModal', track);
}

export function collectTracks(tracks: ModalEvents['CollectModal']) {
  modalEvents.emit('CollectModal', tracks);
}

export function savePicture(picture: ModalEvents['SavePicModal']) {
  modalEvents.emit('SavePicModal', picture);
}

export function choosePlaylist() {
  modalEvents.emit('ChangePlaylist');
}

export function closeNowPlaying() {
  modalEvents.emit('NowPlayingModal', {forceClose: true});
}
