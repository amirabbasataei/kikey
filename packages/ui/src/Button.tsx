import type { ComponentProps } from 'react';

const variants = {
  /** The one main action of a screen. */
  primary: 'bg-brand font-bold text-on-brand active:bg-brand-pressed',
  secondary: 'border border-line font-semibold',
  /** Repeated or rare actions, such as those in a row. */
  quiet: 'font-semibold text-accent',
} as const;

const sizes = {
  /** The smallest allowed touch target is 44 pixels. */
  medium: 'min-h-11 min-w-11 rounded-[14px] px-4 text-sm',
  /** Full width, for the thumb at the bottom of a phone. */
  large: 'min-h-15 w-full rounded-[20px] px-5 text-lg',
} as const;

const unavailable =
  'disabled:border disabled:border-dashed disabled:border-line disabled:bg-transparent disabled:font-medium disabled:text-soft';

interface ButtonProps extends ComponentProps<'button'> {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
}

/** When a button is disabled, the screen says why next to it. */
export function Button({
  variant = 'secondary',
  size = 'medium',
  type = 'button',
  className = '',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-3 whitespace-nowrap ${variants[variant]} ${sizes[size]} ${unavailable} ${className}`}
      {...rest}
    />
  );
}
