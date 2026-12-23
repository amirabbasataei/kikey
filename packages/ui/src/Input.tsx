import { useId, type ComponentProps } from 'react';

interface InputProps extends Omit<ComponentProps<'input'>, 'id' | 'aria-invalid'> {
  label: string;
  /** Only for a search field, whose purpose is clear from its placeholder. */
  hideLabel?: boolean;
  hint?: string | undefined;
  error?: string | undefined;
}

export function Input({
  label,
  hideLabel = false,
  hint,
  error,
  className = '',
  ...rest
}: InputProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1.5 block text-sm font-medium'}>
        {label}
      </label>
      {/* 16 pixels, because iPhones zoom in on fields with smaller text. */}
      <input
        id={id}
        aria-invalid={error !== undefined}
        aria-describedby={note === undefined ? undefined : `${id}-note`}
        className={`block h-12 w-full rounded-[14px] border bg-bg px-4 text-base text-ink placeholder:text-soft ${error === undefined ? 'border-line' : 'border-absent'}`}
        {...rest}
      />
      {note !== undefined && (
        <p
          id={`${id}-note`}
          className={`mt-1.5 text-[13px] leading-5 ${error === undefined ? 'text-soft' : 'text-absent'}`}
        >
          {note}
        </p>
      )}
    </div>
  );
}
