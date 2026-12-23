import { describe, expect, it } from 'vitest';
import {
  formatBalance,
  formatClock,
  formatDuration,
  formatNumber,
  toPersianDigits,
} from './format.ts';

describe('number formatting', () => {
  it('replaces every Latin digit and nothing else', () => {
    expect(toPersianDigits('0123456789')).toBe('۰۱۲۳۴۵۶۷۸۹');
    expect(toPersianDigits('A-1405, شماره 7')).toBe('A-۱۴۰۵, شماره ۷');
    expect(toPersianDigits(1405)).toBe('۱۴۰۵');
  });

  it('groups thousands and shows fractions with Persian separators', () => {
    expect(formatNumber(0)).toBe('۰');
    expect(formatNumber(1500)).toBe('۱٬۵۰۰');
    expect(formatNumber(7.5)).toBe('۷٫۵');
    expect(formatNumber(1234567890)).toBe('۱٬۲۳۴٬۵۶۷٬۸۹۰');
  });

  it.each([
    [0, '۰:۰۰'],
    [5, '۰:۰۵'],
    [252, '۴:۱۲'],
    [510, '۸:۳۰'],
    [11220, '۱۸۷:۰۰'],
  ])('shows %i minutes as a length of time', (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text);
  });

  it.each([
    [0, '۰۰:۰۰'],
    [507, '۰۸:۲۷'],
    [1439, '۲۳:۵۹'],
    [1500, '۰۱:۰۰'],
  ])('shows %i minutes after midnight as a time of day', (minutes, text) => {
    expect(formatClock(minutes)).toBe(text);
  });

  it('puts the sign before the number, isolated from the Persian text around it', () => {
    expect(formatBalance(90)).toBe('\u2066+۱:۳۰\u2069');
    expect(formatBalance(-15)).toBe('\u2066−۰:۱۵\u2069');
    expect(formatBalance(0)).toBe('۰:۰۰');
  });

  it.each([-1, 1.5, Number.NaN])('refuses %d, because time is stored in whole minutes', (value) => {
    expect(() => formatDuration(value)).toThrow(RangeError);
    expect(() => formatClock(value)).toThrow(RangeError);
  });
});
