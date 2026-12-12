// Copyright 2026 Sanjeever
// SPDX-License-Identifier: GPL-3.0-only
const backgrounds = {
  dark: {
    page: '#0b0b0c',
    bar: '#161618',
    elevated: '#242428',
    text: '#fafafc',
    secondaryText: '#aaaab4',
    accent: '#ff4d5a',
    onAccent: '#141312',
    danger: '#ff6b6b',
    border: '#39383b',
    hairline: 'rgba(255,255,255,0.12)',
    glass: 'rgba(26,26,30,0.96)',
    muted: '#6f6c67',
  },
  light: {
    page: '#fcfcfd',
    bar: '#f2f2f5',
    elevated: '#e7e7ec',
    text: '#18191e',
    secondaryText: '#595b66',
    accent: '#df2143',
    onAccent: '#ffffff',
    danger: '#c62828',
    border: '#d9dae0',
    hairline: 'rgba(20,19,18,0.10)',
    glass: 'rgba(255,255,255,0.97)',
    muted: '#8e8a84',
  },
};
export const displayColors = (light: boolean) => backgrounds[light ? 'light' : 'dark'];
export type DisplayColors = ReturnType<typeof displayColors>;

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
  for (const weight of [amount, amount * 0.75, amount * 0.5, amount * 0.25]) {
    const blended = baseRgb.map((channel, index) =>
      Math.round(channel + (tint[index] - channel) * weight),
    );
    const hex = '#' + blended.map((channel) => channel.toString(16).padStart(2, '0')).join('');
    if (contrastRatio(colors.secondaryText, hex) >= 4.5) return hex;
  }
  return base;
}
