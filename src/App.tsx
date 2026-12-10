import { useEffect, useMemo, useState } from 'react';
import { useAuth0 } from '@auth0/auth0-react';
import { createApi, rolesFromToken } from './api';
import type { AppConfig } from './config';
import { Devices } from './Devices';
import { LoanDesk, MyLoans } from './Loans';

type Tab = 'devices' | 'mine' | 'desk';

export function App({ config }: { config: AppConfig }) {
  const { isAuthenticated, isLoading, user, loginWithRedirect, logout, getAccessTokenSilently } = useAuth0();
  const [roles, setRoles] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>('devices');
  const api = useMemo(() => createApi(config, async () => (await getAccessTokenSilently()) ?? ''), [config, getAccessTokenSilently]);

  useEffect(() => {
    if (!isAuthenticated) { setRoles([]); setTab('devices'); return; }
    getAccessTokenSilently().then((t) => setRoles(rolesFromToken(t ?? '', config.auth0Audience))).catch(() => setRoles([]));
  }, [isAuthenticated, getAccessTokenSilently, config.auth0Audience]);

  const isStudent = roles.includes('student');
  const isStaff = roles.includes('staff');
  const tabs: [Tab, string][] = [['devices', 'Devices'], ...(isStudent ? [['mine', 'My loans'] as [Tab, string]] : []), ...(isStaff ? [['desk', 'Loan desk'] as [Tab, string]] : [])];

  return (
    <div className="page">
      <header className="masthead">
        <h1 className="masthead__title">Campus Device Loans</h1>
        <div className="masthead__user">
          {isLoading ? null : isAuthenticated ? (
            <>
              <span className="quiet">{user?.email ?? user?.name}{isStaff ? ' (staff)' : ''}</span>
              <button type="button" className="button--quiet" onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })}>Sign out</button>
            </>
          ) : (
            <button type="button" onClick={() => loginWithRedirect()}>Sign in</button>
          )}
        </div>
      </header>

      {tabs.length > 1 && (
        <nav className="tabs" aria-label="Sections">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" className="tabs__tab" aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>
      )}

      <main>
        {tab === 'devices' && <Devices api={api} signedIn={isAuthenticated} canReserve={isStudent} />}
        {tab === 'mine' && isStudent && <MyLoans api={api} />}
        {tab === 'desk' && isStaff && <LoanDesk api={api} />}
      </main>
    </div>
  );
}
