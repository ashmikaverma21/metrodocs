import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, HOME_BY_ROLE } from './auth/AuthContext';
import Layout from './components/Layout';
import { Spinner } from './components/ui';
import { lazy } from 'react';
import Login from './pages/Login';

// Each page is downloaded only when first opened (code splitting), so a manager's
// browser never loads the admin screens and the first load stays small.
const Upload = lazy(() => import('./pages/clerk/Upload'));
const Pipeline = lazy(() => import('./pages/clerk/Pipeline'));
const ReviewQueue = lazy(() => import('./pages/clerk/ReviewQueue'));
const DocumentDetail = lazy(() => import('./pages/DocumentDetail'));
const Inbox = lazy(() => import('./pages/manager/Inbox'));
const Compliance = lazy(() => import('./pages/manager/Compliance'));
const Search = lazy(() => import('./pages/Search'));
const Overview = lazy(() => import('./pages/director/Overview'));
const Escalations = lazy(() => import('./pages/director/Escalations'));
const SystemHealth = lazy(() => import('./pages/admin/SystemHealth'));
const Users = lazy(() => import('./pages/admin/Users'));
const NotFound = lazy(() => import('./pages/NotFound'));

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <Spinner label="Checking your session" />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

// The backend enforces roles too; this only keeps people out of pages that would 403.
function RequireRole({ roles, children }) {
  const { user } = useAuth();
  if (!roles.includes(user.role)) return <Navigate to={HOME_BY_ROLE[user.role] || '/'} replace />;
  return children;
}

function Home() {
  const { user } = useAuth();
  return <Navigate to={HOME_BY_ROLE[user.role] || '/login'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<Home />} />
        <Route path="/upload" element={<RequireRole roles={['clerk', 'admin', 'manager']}><Upload /></RequireRole>} />
        <Route path="/pipeline" element={<RequireRole roles={['clerk', 'admin']}><Pipeline /></RequireRole>} />
        <Route path="/review" element={<RequireRole roles={['clerk', 'admin']}><ReviewQueue /></RequireRole>} />
        <Route path="/documents/:id" element={<DocumentDetail />} />
        <Route path="/inbox" element={<RequireRole roles={['manager']}><Inbox /></RequireRole>} />
        <Route path="/compliance" element={<RequireRole roles={['manager', 'admin']}><Compliance /></RequireRole>} />
        <Route path="/search" element={<Search />} />
        <Route path="/overview" element={<RequireRole roles={['director', 'admin']}><Overview /></RequireRole>} />
        <Route path="/escalations" element={<RequireRole roles={['director', 'admin']}><Escalations /></RequireRole>} />
        <Route path="/system" element={<RequireRole roles={['admin']}><SystemHealth /></RequireRole>} />
        <Route path="/users" element={<RequireRole roles={['admin']}><Users /></RequireRole>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
