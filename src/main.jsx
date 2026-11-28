import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { BrowserRouter } from 'react-router-dom'
import { DatabaseProvider } from './hooks/useDatabase'
import { LanguageProvider } from './contexts/LanguageContext'
import { authHeader } from './services/sso'

// Every call to the data backend carries the HappiMynd session token
// (services/sso.js). In production (Vercel), relative /api requests are also
// forwarded to the live backend.
function withAuth(init) {
  const headers = new Headers((init && init.headers) || {});
  if (!headers.has('Authorization')) {
    const { Authorization } = authHeader();
    if (Authorization) headers.set('Authorization', Authorization);
  }
  return { ...init, headers };
}

{
  const originalFetch = window.fetch;
  window.fetch = function (input, init) {
    let url = typeof input === 'string' ? input : (input && input.url);
    // Translation is served same-origin by the Vercel serverless function
    // (api/translate.js), which injects the Google key server-side. Never forward
    // it to the data backend, which has no /api/translate route.
    if (typeof url === 'string' && url.includes('/api/translate')) {
      return originalFetch(input, init);
    }
    if (typeof url === 'string' && (url.startsWith('/api') || url.includes('happimynd.com/new_api'))) {
      const targetUrl = import.meta.env.PROD && url.startsWith('/api')
        ? `https://happimynd.com/new_api${url.replace(/^\/api/, '')}`
        : url;

      if (typeof input === 'string') {
        return originalFetch(targetUrl, withAuth({ ...init, credentials: 'omit' }));
      }
      // A Request object: keep its method/body, add the token header.
      const merged = withAuth({ headers: input.headers, ...init });
      return originalFetch(new Request(targetUrl, input), { ...merged, credentials: 'omit' });
    }
    return originalFetch(input, init);
  };
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        <DatabaseProvider>
          <App />
        </DatabaseProvider>
      </LanguageProvider>
    </BrowserRouter>
  </StrictMode>,
)

