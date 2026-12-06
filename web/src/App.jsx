import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, HOME_BY_ROLE } from './auth/AuthContext';
import Layout from './components/Layout';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Upload from './pages/clerk/Upload';
import Pipeline from './pages/clerk/Pipeline';
import ReviewQueue from './pages/clerk/ReviewQueue';
import DocumentDetail from './pages/DocumentDetail';
import Placeholder from './pages/Placeholder';
import NotFound from './pages/NotFound';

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
        {/* Phase 8 */}
        <Route path="/inbox" element={<RequireRole roles={['manager']}><Placeholder title="Inbox" /></RequireRole>} />
        <Route path="/compliance" element={<RequireRole roles={['manager']}><Placeholder title="Compliance calendar" /></RequireRole>} />
        <Route path="/search" element={<Placeholder title="Search" />} />
        <Route path="/overview" element={<RequireRole roles={['director', 'admin']}><Placeholder title="Overview" /></RequireRole>} />
        <Route path="/escalations" element={<RequireRole roles={['director', 'admin']}><Placeholder title="Escalations" /></RequireRole>} />
        <Route path="/system" element={<RequireRole roles={['admin']}><Placeholder title="System health" /></RequireRole>} />
        <Route path="/users" element={<RequireRole roles={['admin']}><Placeholder title="Users and roles" /></RequireRole>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
