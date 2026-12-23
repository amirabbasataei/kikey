import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import { App } from './App.tsx';

it('shows Persian text in a right-to-left page', () => {
  render(<App />);
  expect(screen.getByText('ثبت ورود و خروج، مرخصی و فیش حقوقی')).toBeTruthy();

  const page = new DOMParser().parseFromString(indexHtml, 'text/html');
  expect(page.documentElement.dir).toBe('rtl');
  expect(page.documentElement.lang).toBe('fa');
});
