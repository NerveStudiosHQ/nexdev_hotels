import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { LocaleProvider } from './providers/LocaleProvider';
import { isEnvBrowser } from './utils/misc';
import { initUiScale } from './utils/scale';

initUiScale();

if (isEnvBrowser()) {
  // Stand-in backdrop so the panel is readable while developing in the browser.
  const root = document.getElementById('root')!;
  root.style.background = 'linear-gradient(135deg, #1f1145 0%, #060709 60%)';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LocaleProvider>
      <App />
    </LocaleProvider>
  </StrictMode>,
);
