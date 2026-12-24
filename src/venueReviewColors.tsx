import { createRoot } from 'react-dom/client';
import { HardCourtControls } from './components/HardCourtControls';
import type { HardCourtColors } from './domain/hardCourtColors';
import type { EnvironmentConfiguration } from './domain/environment';

export function createReviewColors(host: HTMLElement, onChange: (colors?: HardCourtColors) => void) {
  const root = createRoot(host);
  return {
    draw: (environment: EnvironmentConfiguration) =>
      root.render(<HardCourtControls environment={environment} onChange={onChange} />),
    dispose: () => root.unmount()
  };
}
