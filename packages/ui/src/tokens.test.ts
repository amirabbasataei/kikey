import { describe, expect, it } from 'vitest';
import css from './tokens.css?raw';

function tokensOf(selector: string): Record<string, string> {
  const block = css.slice(css.indexOf(selector)).split('}')[0] ?? '';
  return Object.fromEntries(
    [...block.matchAll(/--k-([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1] ?? '', m[2] ?? '']),
  );
}

const dark = tokensOf(":root,\n[data-theme='dark']");
const light = { ...dark, ...tokensOf("[data-theme='light'] {") };

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const text = [
  ...['bg', 'sheet', 'track'].flatMap((ground) => [
    ['ink', ground],
    ['soft', ground],
    ['accent', ground],
    ['late', ground],
    ['absent', ground],
  ]),
  ['on-brand', 'brand'],
  ['on-brand', 'brand-pressed'],
  ['on-present', 'present-soft'],
  ['sheet', 'ink'],
];
const graphics = ['accent', 'bar', 'bar-selected', 'goal', 'present', 'late', 'absent'];

describe.each([
  ['dark', dark],
  ['light', light],
])('%s theme', (_, tokens) => {
  const contrast = (a = '', b = '') => {
    const [low = 0, high = 0] = [luminance(tokens[a] ?? ''), luminance(tokens[b] ?? '')].sort(
      (x, y) => x - y,
    );
    return (high + 0.05) / (low + 0.05);
  };

  it.each(text)('has readable %s text on %s', (front, ground) => {
    expect(contrast(front, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(graphics)('has a visible %s shape on a sheet', (shape) => {
    expect(contrast(shape, 'sheet')).toBeGreaterThanOrEqual(3);
  });
});
