import { expect, it } from 'vitest';
import { replayNeedsTab, retainReplay } from '../src/match-replay/session';

const sample = { pathname: '/match-replay', hash: '' };

it('protects a one-time transfer before the lazy route mounts without holding the sample', () => {
  expect(replayNeedsTab({ pathname: '/match-replay/', hash: '#ym-replay' })).toBe(true);
  expect(replayNeedsTab({ pathname: '/editor', hash: '#ym-replay' })).toBe(false);
  expect(replayNeedsTab(sample)).toBe(false);
});

it('keeps the imported replay across route changes and overlapping file dialogs', () => {
  const clear = retainReplay(), close = retainReplay();
  try {
    close();
    close();
    expect(replayNeedsTab({ pathname: '/quick-practice', hash: '' })).toBe(true);
  } finally {
    clear();
    close();
  }
  expect(replayNeedsTab(sample)).toBe(false);
});

it('protects a pending export even if the import hold ends first', () => {
  const cancel = retainReplay(), finish = retainReplay();
  try {
    cancel();
    expect(replayNeedsTab(sample)).toBe(true);
  } finally {
    cancel();
    finish();
  }
  expect(replayNeedsTab(sample)).toBe(false);
});
