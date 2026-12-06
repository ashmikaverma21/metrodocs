// Admin: people, their roles and departments. Roles decide what each person can see.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../components/Toasts';
import { PageHeader, Card, Button, Spinner, ErrorBox } from '../../components/ui';

const ROLES = ['clerk', 'manager', 'director', 'admin'];
const NEEDS_DEPT = (role) => role === 'clerk' || role === 'manager';
const input = 'w-full rounded-lg border border-rule px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-line-blue';

function AddUser({ departments, onDone }) {
  const empty = { name: '', email: '', password: '', role: 'manager', department: '' };
  const [f, setF] = useState(empty);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (!f.name || !f.email || !f.password) return setError('Fill in name, email and password');
    if (NEEDS_DEPT(f.role) && !f.department) return setError(`A ${f.role} needs a department`);
    setBusy(true);
    setError('');
    try {
      await api.post('/users', { ...f, department: NEEDS_DEPT(f.role) ? f.department : null });
      toast(`Added ${f.name}`, 'success');
      setF(empty);
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-bold mb-4">Add a person</h2>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2" noValidate>
        <div><label htmlFor="u-name" className="block text-sm font-semibold mb-1">Name</label><input id="u-name" className={input} value={f.name} onChange={set('name')} /></div>
        <div><label htmlFor="u-email" className="block text-sm font-semibold mb-1">Email</label><input id="u-email" type="email" className={input} value={f.email} onChange={set('email')} /></div>
        <div><label htmlFor="u-pass" className="block text-sm font-semibold mb-1">Starting password</label><input id="u-pass" type="password" className={input} value={f.password} onChange={set('password')} placeholder="At least 8 characters" /></div>
        <div>
          <label htmlFor="u-role" className="block text-sm font-semibold mb-1">Role</label>
          <select id="u-role" className={input} value={f.role} onChange={set('role')}>{ROLES.map((r) => <option key={r} value={r} className="capitalize">{r}</option>)}</select>
        </div>
        {NEEDS_DEPT(f.role) && (
          <div className="sm:col-span-2">
            <label htmlFor="u-dept" className="block text-sm font-semibold mb-1">Department</label>
            <select id="u-dept" className={input} value={f.department} onChange={set('department')}>
              <option value="">Choose a department</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
        )}
        {error && <p className="sm:col-span-2 text-sm text-line-red" role="alert">{error}</p>}
        <div className="sm:col-span-2"><Button variant="primary" type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add person'}</Button></div>
      </form>
    </Card>
  );
}

function UserRow({ u, departments, isMe, onChanged }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function patch(body) {
    setBusy(true);
    try {
      await api.patch(`/users/${u.id}`, body);
      onChanged();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <tr className={`border-b border-rule last:border-0 ${u.isActive ? '' : 'opacity-60'}`}>
      <td className="px-5 py-3"><div className="font-semibold">{u.name}{isMe ? ' (you)' : ''}</div><div className="text-xs text-muted">{u.email}</div></td>
      <td className="px-3 py-3">
        <select aria-label={`Role of ${u.name}`} disabled={busy || isMe} value={u.role}
          onChange={(e) => patch({ role: e.target.value, ...(NEEDS_DEPT(e.target.value) && !u.department ? { department: departments[0] && departments[0].id } : {}) })}
          className="rounded-lg border border-rule bg-white px-2 py-1.5 text-sm capitalize">
          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </td>
      <td className="px-3 py-3">
        {NEEDS_DEPT(u.role) ? (
          <select aria-label={`Department of ${u.name}`} disabled={busy} value={u.department ? u.department.id : ''} onChange={(e) => patch({ department: e.target.value })}
            className="rounded-lg border border-rule bg-white px-2 py-1.5 text-sm">
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        ) : <span className="text-muted text-sm">All departments</span>}
      </td>
      <td className="px-5 py-3 text-right">
        {!isMe && <Button onClick={() => patch({ isActive: !u.isActive })} disabled={busy}>{u.isActive ? 'Disable' : 'Enable'}</Button>}
      </td>
    </tr>
  );
}

export default function Users() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const users = useQuery({ queryKey: ['users'], queryFn: () => api.get('/users').then((r) => r.data.users) });
  const depts = useQuery({ queryKey: ['departments'], queryFn: () => api.get('/departments').then((r) => r.data.departments), staleTime: 300000 });
  const refresh = () => qc.invalidateQueries({ queryKey: ['users'] });

  return (
    <>
      <PageHeader title="Users and roles" subtitle="Managers and clerks belong to one department and see only its documents. Directors and admins see everything." />
      {(users.isLoading || depts.isLoading) && <Spinner />}
      {users.isError && <ErrorBox error={errorMessage(users.error)} onRetry={users.refetch} />}
      {users.data && depts.data && (
        <div className="grid gap-6">
          <Card className="p-0 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-left text-muted"><tr className="border-b border-rule"><th className="px-5 py-3 font-semibold">Person</th><th className="px-3 py-3 font-semibold">Role</th><th className="px-3 py-3 font-semibold">Department</th><th className="px-5 py-3" /></tr></thead>
              <tbody>{users.data.map((u) => <UserRow key={u.id} u={u} departments={depts.data} isMe={u.id === user.id} onChanged={refresh} />)}</tbody>
            </table>
          </Card>
          <AddUser departments={depts.data} onDone={refresh} />
        </div>
      )}
    </>
  );
}
