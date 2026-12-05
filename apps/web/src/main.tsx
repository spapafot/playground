import '@cloudscape-design/global-styles/index.css';
import '@fontsource-variable/inter';
import './theme/console-theme.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import { App } from './App';
import { migrateLegacyStorageKeys } from './legacy-storage';
import { applyConsoleTheme } from './theme/console-theme';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root is missing from index.html');
}

migrateLegacyStorageKeys();
applyConsoleTheme();

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
