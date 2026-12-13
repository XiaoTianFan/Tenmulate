import { useSyncExternalStore } from 'react';

const preference = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const subscribe = (notify: () => void) => {
  preference?.addEventListener('change', notify);
  return () => preference?.removeEventListener('change', notify);
};
const reduced = () => preference?.matches ?? false;

export const useReducedMotion = () => useSyncExternalStore(subscribe, reduced, () => false);
