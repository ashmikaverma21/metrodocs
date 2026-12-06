import { useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, HOME_BY_ROLE } from '../auth/AuthContext';
import { errorMessage } from '../api/client';

// Seeded demo accounts (password Metro@1234), shown so a reviewer can try every role.
const DEMO = [
  { email: 'clerk@metrodocs.dev', label: 'Records clerk' },
  { email: 'mnt.manager@metrodocs.dev', label: 'Maintenance manager' },
  { email: 'director@metrodocs.dev', label: 'Director' },
  { email: 'admin@metrodocs.dev', label: 'Admin' },
];

const STATIONS = ['Upload', 'Read', 'Classify', 'Summarise', 'Deadlines', 'Notify'];

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(params.get('expired') ? 'Your session expired. Please log in again.' : '');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={HOME_BY_ROLE[user.role] || '/'} replace />;

  async function submit(e) {
    e.preventDefault();
    if (!email || !password) return setError('Enter your email and password');
    setBusy(true);
    setError('');
    try {
      const u = await login(email.trim(), password);
      navigate(HOME_BY_ROLE[u.role] || '/', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <section className="hidden lg:flex flex-col justify-between bg-[#00463c] p-12 text-white">
        <div className="flex items-center gap-3">
          <img src="/favicon.svg" alt="" className="h-10 w-10" />
          <span className="text-2xl font-extrabold">MetroDocs</span>
        </div>
        <div>
          <h1 className="text-5xl font-extrabold leading-[1.05] tracking-tight">Every document on one line, from inbox to action.</h1>
          <p className="mt-4 max-w-md text-lg text-white/80">Read, classified, summarised in English and Malayalam, and routed to the right department with its deadlines.</p>
          <div className="mt-10 flex items-center">
            {STATIONS.map((s, i) => (
              <div key={s} className="flex items-center">
                <div className="flex flex-col items-center">
                  <span className="h-5 w-5 rounded-full border-4 border-white bg-[#00463c]" />
                  <span className="mt-2 text-xs font-semibold text-white/80">{s}</span>
                </div>
                {i < STATIONS.length - 1 && <span className={`mx-1 mb-6 h-2 w-10 rounded ${i === 0 || i === STATIONS.length - 2 ? 'bg-line-blue' : 'bg-line-green'}`} />}
              </div>
            ))}
          </div>
        </div>
        <p className="text-sm text-white/60">Built on Smart India Hackathon 2025 problem statement SIH25080 (Kochi Metro Rail).</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm" noValidate>
          <div className="lg:hidden mb-8 flex items-center gap-2">
            <img src="/favicon.svg" alt="" className="h-9 w-9" />
            <span className="text-xl font-extrabold">MetroDocs</span>
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight">Log in</h2>
          <p className="text-muted mt-1 mb-6">Use your KMRL account.</p>

          <label htmlFor="email" className="block text-sm font-semibold mb-1">Email</label>
          <input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-rule px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-line-blue" />

          <label htmlFor="password" className="block text-sm font-semibold mt-4 mb-1">Password</label>
          <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-rule px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-line-blue" />

          {error && <p className="mt-3 text-sm text-line-red" role="alert">{error}</p>}

          <button type="submit" disabled={busy} className="mt-6 w-full rounded-lg bg-line-blue py-2.5 font-bold text-white hover:bg-blue-700 disabled:opacity-60">
            {busy ? 'Logging in…' : 'Log in'}
          </button>

          <div className="mt-8 rounded-xl bg-panel p-4">
            <p className="text-sm font-semibold">Demo accounts</p>
            <p className="text-xs text-muted mb-3">Password: Metro@1234</p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO.map((d) => (
                <button type="button" key={d.email} onClick={() => { setEmail(d.email); setPassword('Metro@1234'); setError(''); }}
                  className="rounded-lg border border-rule bg-white px-2 py-2 text-xs font-semibold hover:border-line-blue">
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
