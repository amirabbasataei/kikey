/** The calculations behind the ring and the weekly bars. All times are whole minutes. */

/** The filled part of a ring, from 0 to 1. A day without required hours is full once there is work. */
export function ringPart(minutes: number, required: number): number {
  if (minutes <= 0) return 0;
  return required <= 0 ? 1 : Math.min(minutes / required, 1);
}

export interface RingShape {
  radius: number;
  length: number;
  /** The unfilled part of the circle, for `stroke-dashoffset`. */
  offset: number;
}

export function ringShape(size: number, stroke: number, part: number): RingShape {
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  return { radius, length, offset: length * (1 - part) };
}

export interface DayMinutes {
  minutes: number;
  /** From the employee's work rule. 0 on a day off. */
  required: number;
}

export interface WeekShape {
  /** One height per day. A day without work keeps a thin line, so that its place stays visible. */
  heights: number[];
  /** The height of the required time per day. Null on a day off. */
  goals: (number | null)[];
  /** The one height of the target line, when every working day has the same required time. */
  sharedGoal: number | null;
  total: number;
  target: number;
}

const THIN_LINE = 6;

/** Bars start at zero, and the longest day or target fills the height. */
export function weekShape(days: readonly DayMinutes[], height: number): WeekShape {
  const longest = Math.max(1, ...days.flatMap((day) => [day.minutes, day.required]));
  const scale = height / longest;
  const goals = days.map((day) => (day.required > 0 ? day.required * scale : null));
  const different = new Set(goals.filter((goal) => goal !== null));
  return {
    heights: days.map((day) => Math.max(THIN_LINE, day.minutes * scale)),
    goals,
    sharedGoal: different.size === 1 ? ([...different][0] ?? null) : null,
    total: days.reduce((sum, day) => sum + day.minutes, 0),
    target: days.reduce((sum, day) => sum + day.required, 0),
  };
}
