// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
export function neteaseArtwork(image?: string | null, size?: number): string | undefined {
  if (!image) return undefined;
  const uri = image.replace(/^http:/, 'https:');
  if (!size) return uri;
  return `${uri}${uri.includes('?') ? '&' : '?'}param=${size}y${size}`;
}
