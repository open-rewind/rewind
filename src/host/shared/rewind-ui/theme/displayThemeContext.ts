// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {createContext} from 'react';
import {displayColors} from './artworkColors';

export const DisplayThemeContext = createContext(displayColors(false));
