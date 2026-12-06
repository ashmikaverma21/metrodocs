// Every overdue deadline across the organisation, most overdue first.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { useSocketEvent } from '../../realtime/SocketProvider';
import { PageHeader, Card, Spinner, ErrorBox, Empty } from '../../components/ui';
import DeadlineList from '../../components/DeadlineList';

export default function Escalations() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['deadlines', 'escalations'], queryFn: () => api.get('/deadlines', { params: { status: 'overdue' } }).then((r) => r.data.deadlines) });
  useSocketEvent('deadline:updated', () => qc.invalidateQueries({ queryKey: ['deadlines', 'escalations'] }));

  const byDept = (q.data || []).reduce((m, d) => ({ ...m, [d.department ? d.department.name : 'Unknown']: (m[d.department ? d.department.name : 'Unknown'] || 0) + 1 }), {});

  return (
    <>
      <PageHeader title="Escalations" subtitle="Overdue obligations across all departments. Department managers close them; you see them here until they do." />
      {q.data && q.data.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {Object.entries(byDept).sort((a, b) => b[1] - a[1]).map(([name, n]) => (
            <span key={name} className="rounded-full bg-red-50 px-3 py-1 text-sm font-semibold text-line-red">{name}: {n}</span>
          ))}
        </div>
      )}
      {q.isLoading && <Spinner />}
      {q.isError && <ErrorBox error={errorMessage(q.error)} onRetry={q.refetch} />}
      {q.data && q.data.length === 0 && <Empty title="Nothing is overdue">Every department is on time.</Empty>}
      {q.data && q.data.length > 0 && (
        <Card className="py-1">
          <DeadlineList deadlines={q.data} canEdit={user.role === 'admin'} onChanged={() => qc.invalidateQueries({ queryKey: ['deadlines'] })} />
        </Card>
      )}
    </>
  );
}
