import { useState, type ReactNode } from 'react';
import { formatDuration } from './format.ts';
import { weekShape, type DayMinutes } from './timeShapes.ts';

export interface WeekBarsDay extends DayMinutes {
  /** Full name for the title and for screen readers, such as شنبه */
  name: string;
  /** One letter under the bar. */
  letter: string;
  state: 'past' | 'today' | 'future';
  /** Shown next to the title while the day is selected, such as its first entry and last exit. */
  detail: ReactNode;
}

interface WeekBarsProps {
  /** In calendar order. The first day appears on the right. */
  days: readonly WeekBarsDay[];
  title?: string;
}

const BAR_HEIGHT = 98;
const LETTER_HEIGHT = 26;

const colors = { past: 'bg-bar', today: 'bg-accent', future: 'bg-line' } as const;

/** Worked time per day against the required time. Tapping a bar shows that day. */
export function WeekBars({ days, title = 'این هفته' }: WeekBarsProps) {
  const [selected, setSelected] = useState<number | null>(null);
  const shape = weekShape(days, BAR_HEIGHT);
  const day = selected === null ? undefined : days[selected];
  const goalLine = (goal: number) => (
    <span
      className="pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed border-goal"
      style={{ bottom: LETTER_HEIGHT + goal }}
    />
  );

  return (
    <div className="text-[13px] leading-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base leading-6 font-bold">{day ? day.name : title}</h3>
        <span aria-live="polite" className="text-end text-soft">
          {day ? (
            day.detail
          ) : (
            <>
              <b className="font-semibold text-ink tabular-nums">{formatDuration(shape.total)}</b>
              {' از '}
              {formatDuration(shape.target)}
            </>
          )}
        </span>
      </div>
      <div className="relative mt-3 flex justify-between gap-1">
        {days.map(({ name, letter, minutes, state }, index) => {
          const isSelected = index === selected;
          const goal = shape.goals[index];
          const color = isSelected && state === 'past' ? 'bg-bar-selected' : colors[state];
          const text =
            state === 'today' ? 'font-bold text-accent' : isSelected ? 'text-ink' : 'text-soft';
          return (
            <button
              key={name}
              type="button"
              aria-pressed={isSelected}
              aria-label={`${name}، ${minutes > 0 ? formatDuration(minutes) : 'بدون ساعت'}`}
              onClick={() => {
                setSelected(isSelected ? null : index);
              }}
              className={`relative flex h-32 shrink basis-12 flex-col items-center justify-end rounded-lg ${text}`}
            >
              <span
                className={`mb-1.5 block w-full ${minutes > 0 ? 'rounded-lg' : 'rounded-[3px]'} ${color}`}
                style={{ height: shape.heights[index] }}
              />
              {letter}
              {shape.sharedGoal === null && typeof goal === 'number' && goalLine(goal)}
            </button>
          );
        })}
        {shape.sharedGoal !== null && goalLine(shape.sharedGoal)}
      </div>
    </div>
  );
}
