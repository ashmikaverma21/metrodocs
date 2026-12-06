// Compliance calendar: every deadline of the department, with assignment and completion.
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { useSocketEvent } from '../../realtime/SocketProvider';
import { PageHeader, Card, Spinner, ErrorBox, Empty } from '../../components/ui';
import DeadlineList from '../../components/DeadlineList';

const TABS = [
  { key: 'open', label: 'Open' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'done', label: 'Done' },
];

export default function Compliance() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState('open');
  const q = useQuery({ queryKey: ['deadlines', 'calendar', tab], queryFn: () => api.get('/deadlines', { params: { status: tab } }).then((r) => r.data.deadlines) });
  const team = useQuery({ queryKey: ['team'], queryFn: () => api.get('/users/team').then((r) => r.data.users), enabled: user.role === 'manager', staleTime: 300000 });
  const counts = useQuery({
    queryKey: ['deadlines', 'counts'],
    queryFn: async () => {
      const [o, l] = await Promise.all([api.get('/deadlines', { params: { status: 'open' } }), api.get('/deadlines', { params: { status: 'overdue' } })]);
      return { open: o.data.deadlines.length, overdue: l.data.deadlines.length };
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ['deadlines'] });
  useSocketEvent('deadline:updated', refresh);

  // Done deadlines read best newest first; open and overdue ones soonest first.
  const list = q.data ? (tab === 'done' ? [...q.data].reverse() : q.data) : [];

  return (
    <>
      <PageHeader title="Compliance calendar" subtitle="Every obligation found in your department's documents." />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${tab === t.key ? (t.key === 'overdue' ? 'border-line-red bg-red-50 text-line-red' : 'border-line-blue bg-blue-50 text-line-blue') : 'border-rule hover:bg-panel'}`}>
            {t.label}{counts.data && t.key !== 'done' ? ` (${counts.data[t.key]})` : ''}
          </button>
        ))}
      </div>
      {q.isLoading && <Spinner />}
      {q.isError && <ErrorBox error={errorMessage(q.error)} onRetry={q.refetch} />}
      {q.data && list.length === 0 && (
        <Empty title={tab === 'overdue' ? 'Nothing overdue' : tab === 'done' ? 'Nothing completed yet' : 'No open deadlines'}>
          {tab === 'open' ? 'Deadlines appear here when the AI finds them in a document.' : ''}
        </Empty>
      )}
      {list.length > 0 && (
        <Card className="py-1">
          <DeadlineList deadlines={list} team={team.data} canEdit={user.role === 'manager' || user.role === 'admin'} onChanged={refresh} />
        </Card>
      )}
    </>
  );
}
