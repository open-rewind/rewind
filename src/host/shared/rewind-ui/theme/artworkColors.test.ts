// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
import {artworkSurface, contrastRatio, displayColors} from './artworkColors';

test('封面取色在两种主题保留正文对比度，也能回到无封面配色', () => {
  for (const light of [true, false]) {
    const colors = displayColors(light);
    for (const surface of ['page', 'bar'] as const) {
      for (const swatch of ['#ffffff', '#000000', '#c93477', '#ffff00', '#005bfc']) {
        const background = artworkSurface(light, swatch, surface);
        expect(background).not.toBe(colors[surface]);
        expect(contrastRatio(colors.secondaryText, background)).toBeGreaterThanOrEqual(4.5);
      }
      expect(artworkSurface(light, undefined, surface)).toBe(colors[surface]);
      expect(artworkSurface(light, '无效颜色', surface)).toBe(colors[surface]);
    }
  }
});
