// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import qqmusic from './index';
export const getWebSession = () => qqmusic.getWebSession();
export const beginAccountSwitch = () => qqmusic.beginAccountSwitch();
export const parseSession = (cookies: string) => qqmusic.parseSession(cookies);
export const getSession = () => qqmusic.getSession();
export const acceptWebSession = (cookies?: string) => qqmusic.acceptWebSession(cookies);
export const logout = () => qqmusic.logout();
