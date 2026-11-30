// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
const backgrounds = {
  dark: {
    page: '#151816',
    bar: '#202522',
    secondaryText: '#b8c2b9',
    accent: '#cee7cf',
    border: '#374039',
  },
  light: {
    page: '#f8f9f5',
    bar: '#edf1ea',
    secondaryText: '#4c5b50',
    accent: '#285735',
    border: '#c9d3c7',
  },
};
export const displayColors = (light: boolean) => backgrounds[light ? 'light' : 'dark'];

function channels(hex: string) {
  return [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16));
}

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((channel) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string) {
  const a = luminance(channels(foreground));
  const b = luminance(channels(background));
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function artworkSurface(
  light: boolean,
  swatch: string | undefined,
  surface: 'page' | 'bar' = 'page',
) {
  const colors = displayColors(light);
  const base = colors[surface];
  if (!swatch || !/^#[0-9a-f]{6}$/i.test(swatch)) return base;
  const baseRgb = channels(base);
  const tint = channels(swatch);
  const amount = surface === 'bar' ? 0.16 : light ? 0.28 : 0.5;
  for (const weight of [amount, amount * 0.75, amount * 0.5, amount * 0.375]) {
    const blended = baseRgb.map((channel, index) =>
      Math.round(channel + (tint[index] - channel) * weight),
    );
    const hex = '#' + blended.map((channel) => channel.toString(16).padStart(2, '0')).join('');
    if (contrastRatio(colors.secondaryText, hex) >= 4.5) return hex;
  }
  return base;
}
