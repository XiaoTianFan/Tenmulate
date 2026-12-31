import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { routeFromPath } from './app/routes';
import { primeStudy } from './match-replay/library/studyFetch';
import { primeYM } from './match-replay/ymTransfer';
import { App } from './app/App';
import './styles.css';
import './scrollbars.css';
import { registerPwa } from './app/registerPwa';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Tenmulate root element was not found.');
}

if (routeFromPath(location.pathname) === 'replay') {
  primeYM();
  if (!location.hash && new URLSearchParams(location.search).get('study')==='1') primeStudy();
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registerPwa();
