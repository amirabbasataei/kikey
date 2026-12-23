import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Button, Dialog, EmptyState, Input, ListRow, Ring, Table } from './index.ts';
import { ToastProvider, useToast, WeekBars, type TableColumn, type WeekBarsDay } from './index.ts';

beforeAll(() => {
  // jsdom has the element but not its methods.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});

afterEach(cleanup);

describe('Ring', () => {
  const arcs = (container: HTMLElement) => container.querySelectorAll('circle').length - 1;

  it('draws an arc only when there is something to show', () => {
    const { container, rerender } = render(
      <Ring minutes={0} required={510} size={32} stroke={4} />,
    );
    expect(arcs(container)).toBe(0);
    rerender(<Ring minutes={252} required={510} size={32} stroke={4} />);
    expect(arcs(container)).toBe(1);
  });
});

describe('WeekBars', () => {
  const days: WeekBarsDay[] = [
    {
      name: 'شنبه',
      letter: 'ش',
      minutes: 510,
      required: 510,
      state: 'past',
      detail: '۰۸:۱۵ تا ۱۶:۴۵',
    },
    {
      name: 'یکشنبه',
      letter: 'ی',
      minutes: 252,
      required: 510,
      state: 'today',
      detail: 'از ۰۸:۲۷',
    },
    {
      name: 'دوشنبه',
      letter: 'د',
      minutes: 0,
      required: 510,
      state: 'future',
      detail: 'هنوز نرسیده',
    },
  ];

  it('shows the total, then a day when its bar is tapped, then the total again', () => {
    render(<WeekBars days={days} />);
    expect(screen.getByRole('heading').textContent).toBe('این هفته');
    expect(screen.getByText('۱۲:۴۲')).toBeTruthy();

    const bar = screen.getByRole('button', { name: 'شنبه، ۸:۳۰' });
    fireEvent.click(bar);
    expect(screen.getByRole('heading').textContent).toBe('شنبه');
    expect(screen.getByText('۰۸:۱۵ تا ۱۶:۴۵')).toBeTruthy();
    expect(bar.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(bar);
    expect(screen.getByRole('heading').textContent).toBe('این هفته');
  });

  it('says in words that a day has no hours', () => {
    render(<WeekBars days={days} />);
    expect(screen.getByRole('button', { name: 'دوشنبه، بدون ساعت' })).toBeTruthy();
  });
});

describe('Button', () => {
  it('does not submit a form unless asked to', () => {
    render(<Button>ثبت</Button>);
    expect(screen.getByRole<HTMLButtonElement>('button').type).toBe('button');
  });
});

describe('Input', () => {
  it('connects the label and the error to the field', () => {
    render(<Input label="شمارهٔ موبایل" hint="۱۱ رقم" error="این شماره کامل نیست" />);
    const field = screen.getByLabelText('شمارهٔ موبایل');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    const note = document.getElementById(field.getAttribute('aria-describedby') ?? '');
    expect(note?.textContent).toBe('این شماره کامل نیست');
  });
});

describe('ListRow', () => {
  it('is a button only when it can be opened', () => {
    const onSelect = vi.fn();
    const { rerender } = render(<ListRow title="سارا محمدی" />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<ListRow title="سارا محمدی" detail="ورود ۰۸:۲۷" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onSelect).toHaveBeenCalledOnce();
  });
});

describe('Table', () => {
  interface Row {
    name: string;
    unpaid: number;
  }
  const rows: Row[] = [
    { name: 'پریسا اکبری', unpaid: 10 },
    { name: 'بهرام رحیمی', unpaid: 428 },
    { name: 'گلناز کریمی', unpaid: 0 },
  ];
  const columns: TableColumn<Row>[] = [
    { key: 'name', header: 'نام', cell: (row) => row.name, sortValue: (row) => row.name },
    { key: 'unpaid', header: 'کسر از حقوق', cell: (row) => row.unpaid, sortValue: (r) => r.unpaid },
  ];
  const names = () =>
    screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[0]?.textContent);
  const table = (shown: Row[], onSelect?: (row: Row) => void) => (
    <Table
      label="کارکرد ماه"
      columns={columns}
      rows={shown}
      rowKey={(row) => row.name}
      empty="کسی پیدا نشد."
      {...(onSelect && { onSelect })}
    />
  );

  it('sorts names by the Persian alphabet and numbers from the largest', () => {
    render(table(rows));
    expect(names()).toEqual(['پریسا اکبری', 'بهرام رحیمی', 'گلناز کریمی']);

    fireEvent.click(screen.getByRole('button', { name: 'نام' }));
    expect(names()).toEqual(['بهرام رحیمی', 'پریسا اکبری', 'گلناز کریمی']);

    const unpaid = screen.getByRole('button', { name: 'کسر از حقوق' });
    fireEvent.click(unpaid);
    expect(names()).toEqual(['بهرام رحیمی', 'پریسا اکبری', 'گلناز کریمی']);
    expect(unpaid.closest('th')?.getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(unpaid);
    expect(names()).toEqual(['گلناز کریمی', 'پریسا اکبری', 'بهرام رحیمی']);
  });

  it('selects a row once, from the mouse or the keyboard button', () => {
    const onSelect = vi.fn();
    render(table(rows, onSelect));
    fireEvent.click(screen.getByRole('button', { name: 'پریسا اکبری' }));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(rows[0]);
  });

  it('explains an empty result', () => {
    render(table([]));
    expect(screen.getByText('کسی پیدا نشد.')).toBeTruthy();
  });
});

describe('Dialog', () => {
  it('opens as a named dialog and closes in every way', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Dialog open={false} onClose={onClose} title="چرا رد می‌کنید؟">
        متن
      </Dialog>,
    );
    expect(screen.queryByText('متن')).toBeNull();
    rerender(
      <Dialog open onClose={onClose} title="چرا رد می‌کنید؟">
        متن
      </Dialog>,
    );
    const dialog = screen.getByRole<HTMLDialogElement>('dialog', { name: 'چرا رد می‌کنید؟' });
    expect(dialog.open).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'بستن' }));
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    fireEvent.pointerDown(dialog);
    fireEvent.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('stays open when a press starts inside and ends outside', () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="دلیل">
        متن
      </Dialog>,
    );
    fireEvent.pointerDown(screen.getByText('متن'));
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('Toast', () => {
  function Decision({ onUndo }: { onUndo: () => void }) {
    const show = useToast();
    return (
      <Button
        onClick={() => {
          show({ text: 'تأیید شد', action: { label: 'برگرداندن', onAction: onUndo } });
        }}
      >
        تأیید
      </Button>
    );
  }

  it('offers the action for a few seconds', () => {
    vi.useFakeTimers();
    const onUndo = vi.fn();
    render(
      <ToastProvider>
        <Decision onUndo={onUndo} />
      </ToastProvider>,
    );
    const status = screen.getByRole('status');
    fireEvent.click(screen.getByRole('button', { name: 'تأیید' }));
    expect(status.textContent).toContain('تأیید شد');
    fireEvent.click(screen.getByRole('button', { name: 'برگرداندن' }));
    expect(onUndo).toHaveBeenCalledOnce();
    expect(status.textContent).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'تأیید' }));
    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(status.textContent).toBe('');
    vi.useRealTimers();
  });
});

describe('EmptyState', () => {
  it('says what is empty and why', () => {
    render(<EmptyState title="فعلاً کاری با شما نیست">درخواست تازه‌ای نیست.</EmptyState>);
    expect(screen.getByRole('heading').textContent).toBe('فعلاً کاری با شما نیست');
    expect(screen.getByText('درخواست تازه‌ای نیست.')).toBeTruthy();
  });
});
