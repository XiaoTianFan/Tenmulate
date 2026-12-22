import { registerSW } from 'virtual:pwa-register';
import { replayNeedsTab } from '../match-replay/session';
import { updatePwaState } from './pwaStatus';

export const registerPwa = (): void => {
  registerSW({
    immediate: true,
    onOfflineReady: () => updatePwaState({ offlineReady: true }),
    onNeedRefresh: () => updatePwaState({ needsRefresh: true }),
    onNeedReload: () => {
      if (replayNeedsTab(window.location)) updatePwaState({ needsRefresh: true });
      else window.location.reload();
    },
    onRegisterError: (error) => updatePwaState({ error: error instanceof Error ? error.message : String(error) }),
  });
};
