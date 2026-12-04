import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { normalizeLegacyPathnameToHash } from './utils/routes.ts';
import './index.css';

const upgradedHashUrl = normalizeLegacyPathnameToHash(
  window.location.pathname,
  window.location.hash,
);
if (upgradedHashUrl) {
  window.history.replaceState(null, '', upgradedHashUrl + window.location.search);
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <HashRouter>
      <App />
    </HashRouter>
  </ErrorBoundary>,
);
