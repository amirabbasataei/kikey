import { describe, expect, it } from 'vitest';
import { ringPart, ringShape, weekShape } from './timeShapes.ts';

describe('ring', () => {
  it('fills with the share of the required time and stops at a full circle', () => {
    expect(ringPart(0, 510)).toBe(0);
    expect(ringPart(255, 510)).toBe(0.5);
    expect(ringPart(510, 510)).toBe(1);
    expect(ringPart(700, 510)).toBe(1);
  });

  it('follows the required time of the work rule', () => {
    expect(ringPart(240, 480)).toBe(0.5);
    expect(ringPart(240, 240)).toBe(1);
  });

  it('handles a day off, where nothing is required', () => {
    expect(ringPart(0, 0)).toBe(0);
    expect(ringPart(60, 0)).toBe(1);
  });

  it('keeps the whole stroke inside the box', () => {
    const { radius, length, offset } = ringShape(202, 14, 0.25);
    expect(radius + 14 / 2).toBe(101);
    expect(length).toBeCloseTo(2 * Math.PI * 94);
    expect(offset / length).toBeCloseTo(0.75);
  });
});

describe('weekly bars', () => {
  const day = (minutes: number, required = 510) => ({ minutes, required });

  it('starts at zero, so heights are proportional to time', () => {
    const { heights } = weekShape([day(510), day(255), day(102)], 100);
    expect(heights).toEqual([100, 50, 20]);
  });

  it('scales to the longest day and lowers the target line', () => {
    const { heights, sharedGoal } = weekShape([day(1020), day(510)], 100);
    expect(heights).toEqual([100, 50]);
    expect(sharedGoal).toBe(50);
  });

  it('keeps a thin line for days without work', () => {
    expect(weekShape([day(510), day(0)], 98).heights).toEqual([98, 6]);
  });

  it('adds up the week, including the days to come', () => {
    const { total, target } = weekShape([day(510), day(540), day(0), day(0), day(0)], 98);
    expect([total, target]).toEqual([1050, 2550]);
  });

  it('gives each day its own target when the rule differs per weekday', () => {
    const { goals, sharedGoal } = weekShape([day(480, 480), day(240, 240)], 100);
    expect(goals).toEqual([100, 50]);
    expect(sharedGoal).toBeNull();
  });

  it('has no target on a day off, and one line for the other days', () => {
    const { goals, sharedGoal, target } = weekShape([day(510), day(120, 0)], 100);
    expect(goals).toEqual([100, null]);
    expect(sharedGoal).toBe(100);
    expect(target).toBe(510);
  });

  it('draws an empty week without dividing by zero', () => {
    const { heights, sharedGoal } = weekShape([day(0, 0), day(0, 0)], 98);
    expect(heights).toEqual([6, 6]);
    expect(sharedGoal).toBeNull();
  });
});
