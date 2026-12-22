import { routeFromPath } from '../app/routes';

export const transferFragment = '#ym-replay';

// Store only a token here. Keep private files out of the service worker cache.
// A viewer can own an imported match and an export dialog at the same time.
const holds = new Set<symbol>();
export function retainReplay() {
  const token = Symbol();
  holds.add(token);
  return () => { holds.delete(token); };
}

export function replayNeedsTab({ hash, pathname }: Pick<Location, 'hash' | 'pathname'>) {
  // The service worker can activate before the lazy viewer mounts and
  // takes ownership of the one-use message port.
  return holds.size > 0 || (hash === transferFragment && routeFromPath(pathname) === 'replay');
}
