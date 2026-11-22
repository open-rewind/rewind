// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {getConsumerSignal, getContext} from '../../rewind-ui/runtime';
import type {TrackFields} from './track';

export default {
  async getUrlFromOther(track: TrackFields, source: string) {
    const matching = getContext().get('crossSource');
    return matching ? matching.download(track, source, {signal: getConsumerSignal()}) : null;
  },
};
