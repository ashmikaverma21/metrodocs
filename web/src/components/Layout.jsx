// App shell: sidebar with the pages this role may open, top bar with bell and user.
import { Suspense } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useSocket } from '../realtime/SocketProvider';
import NotificationBell from './NotificationBell';
import { Spinner } from './ui';

export const NAV = {
  clerk: [
    { to: '/upload', label: 'Upload' },
    { to: '/pipeline', label: 'Pipeline status' },
    { to: '/review', label: 'Review queue' },
  ],
  manager: [
    { to: '/inbox', label: 'Inbox' },
    { to: '/compliance', label: 'Compliance' },
    { to: '/search', label: 'Search' },
  ],
  director: [
    { to: '/overview', label: 'Overview' },
    { to: '/escalations', label: 'Escalations' },
    { to: '/search', label: 'Search' },
  ],
  admin: [
    { to: '/system', label: 'System health' },
    { to: '/users', label: 'Users and roles' },
    { to: '/overview', label: 'Overview' },
    { to: '/pipeline', label: 'Pipeline status' },
    { to: '/review', label: 'Review queue' },
    { to: '/upload', label: 'Upload' },
  ],
};

const ROLE_LABEL = { clerk: 'Records clerk', manager: 'Manager', director: 'Director', admin: 'Admin' };

export default function Layout() {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const navigate = useNavigate();
  const items = NAV[user.role] || [];

  return (
    <div className="min-h-screen md:grid md:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="border-b border-rule bg-panel md:border-b-0 md:border-r md:min-h-screen">
        <div className="flex items-center gap-2 px-5 py-4">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <span className="text-lg font-extrabold">MetroDocs</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible" aria-label="Main">
          {items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              className={({ isActive }) => `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${isActive ? 'bg-white text-ink shadow-[inset_3px_0_0_var(--color-line-blue)]' : 'text-muted hover:bg-white/70'}`}
            >
              {i.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <header className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3 md:px-8">
          <span className={`flex items-center gap-2 text-xs font-semibold ${connected ? 'text-line-green' : 'text-muted'}`}>
            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-line-green' : 'bg-rule'}`} />
            {connected ? 'Live' : 'Connecting'}
          </span>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="text-right leading-tight">
              <div className="text-sm font-bold">{user.name}</div>
              <div className="text-xs text-muted">{ROLE_LABEL[user.role]}{user.department ? ` · ${user.department.name}` : ''}</div>
            </div>
            <button onClick={() => { logout(); navigate('/login'); }} className="rounded-lg border border-rule px-3 py-1.5 text-sm font-semibold hover:bg-panel">Log out</button>
          </div>
        </header>
        <main className="px-5 py-6 md:px-8 md:py-8 max-w-[1240px]">
          <Suspense fallback={<Spinner />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
