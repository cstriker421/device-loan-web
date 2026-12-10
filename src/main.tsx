import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Auth0Provider } from '@auth0/auth0-react';
import { App } from './App';
import { loadConfig } from './config';
import './styles.css';

const root = createRoot(document.getElementById('root')!);

loadConfig()
  .then((config) =>
    root.render(
      <StrictMode>
        {/* Sign-in with PKCE; tokens stay in memory, never in local storage */}
        <Auth0Provider
          domain={config.auth0Domain}
          clientId={config.auth0ClientId}
          authorizationParams={{ redirect_uri: window.location.origin, audience: config.auth0Audience }}
        >
          <App config={config} />
        </Auth0Provider>
      </StrictMode>,
    ),
  )
  .catch((error: Error) => root.render(<p className="notice notice--error" role="alert">The app could not start: {error.message}</p>));
