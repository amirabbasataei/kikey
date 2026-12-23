import type { CSSProperties, ReactNode } from 'react';
import { ringPart, ringShape } from './timeShapes.ts';

const tones = {
  /** The person's own day. */
  accent: 'stroke-accent',
  /** Other people in a list, where the routine stays neutral. */
  quiet: 'stroke-soft',
  late: 'stroke-late',
  /** Nothing to fill, so the empty circle carries the color. */
  absent: 'stroke-absent',
} as const;

interface RingProps {
  minutes: number;
  /** From the employee's work rule, never a constant. */
  required: number;
  size: number;
  stroke: number;
  tone?: keyof typeof tones;
  /** Text inside the ring. */
  children?: ReactNode;
}

/**
 * The signature element: a day that fills up. It is decoration for screen readers, so the same
 * values must also be present as text, inside the ring or next to it.
 */
export function Ring({ minutes, required, size, stroke, tone = 'accent', children }: RingProps) {
  const part = ringPart(minutes, required);
  const { radius, length, offset } = ringShape(size, stroke, part);
  const circle = { cx: size / 2, cy: size / 2, r: radius, fill: 'none', strokeWidth: stroke };
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="block size-full -rotate-90" aria-hidden>
        <circle {...circle} className={tone === 'absent' ? tones.absent : 'stroke-track'} />
        {part > 0 && tone !== 'absent' && (
          <circle
            {...circle}
            className={`animate-draw ${tones[tone]}`}
            strokeLinecap="round"
            strokeDasharray={length}
            strokeDashoffset={offset}
            style={{ '--ring-length': length } as CSSProperties}
          />
        )}
      </svg>
      {children !== undefined && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
      )}
    </div>
  );
}
