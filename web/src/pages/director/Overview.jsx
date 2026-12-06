// Director's overview: the finding first, key figures, then each department's record.
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../api/client';
import { useSocketEvent } from '../../realtime/SocketProvider';
import { Card, Spinner, ErrorBox, formatDate } from '../../components/ui';

function Figure({ label, value, tone = '' }) {
  return (
    <div className="rounded-xl bg-panel px-4 py-3">
      <div className="text-sm text-muted">{label}</div>
      <div className={`text-3xl font-extrabold whitespace-nowrap ${tone}`}>{value}</div>
    </div>
  );
}

function headline(s) {
  if (s.overdueDeadlines === 0) return 'Every deadline is on track';
  const late = s.perDepartment.filter((d) => d.overdue > 0).length;
  return `${s.overdueDeadlines} deadline${s.overdueDeadlines > 1 ? 's are' : ' is'} overdue across ${late} department${late > 1 ? 's' : ''}`;
}

const STATUS_ORDER = [['processed', 'Processed', 'bg-line-green'], ['needs_review', 'Needs review', 'bg-line-amber'], ['received', 'In progress', 'bg-line-blue'], ['ocr_done', 'In progress', 'bg-line-blue'], ['failed', 'Failed', 'bg-line-red']];

export default function Overview() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['stats'], queryFn: () => api.get('/stats/overview').then((r) => r.data), refetchInterval: 30000 });
  useSocketEvent('document:updated', () => qc.invalidateQueries({ queryKey: ['stats'] }));
  useSocketEvent('deadline:updated', () => qc.invalidateQueries({ queryKey: ['stats'] }));

  if (q.isLoading) return <Spinner />;
  if (q.isError) return <ErrorBox error={errorMessage(q.error)} onRetry={q.refetch} />;
  const s = q.data;
  const totalDocs = Object.values(s.statusCounts).reduce((a, b) => a + b, 0) || 1;
  const depts = [...s.perDepartment].sort((a, b) => (b.overdue - a.overdue) || ((a.onTimePct ?? 101) - (b.onTimePct ?? 101)));

  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">{headline(s)}</h1>
      <p className="mt-1 mb-6 text-muted">All departments, live.</p>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure label="Documents this month" value={s.docsThisMonth} />
        <Figure label="Open deadlines" value={s.openDeadlines} />
        <Figure label="Overdue" value={s.overdueDeadlines} tone={s.overdueDeadlines ? 'text-line-red' : 'text-line-green'} />
        <Figure label="Average processing" value={s.avgProcessingSeconds != null ? `${s.avgProcessingSeconds} s` : '…'} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <h2 className="text-lg font-bold">Deadlines met on time, by department</h2>
          <p className="text-sm text-muted mb-4">Completed on time out of all deadlines whose outcome is known. Most late first.</p>
          <div className="space-y-3">
            {depts.map((d) => (
              <div key={d.id} className="grid grid-cols-[110px_minmax(0,1fr)_92px] items-center gap-3 text-sm">
                <span className="font-semibold truncate">{d.name}</span>
                <span className="h-3 rounded-full bg-panel" aria-hidden="true">
                  {d.onTimePct != null && <span className={`block h-3 rounded-full ${d.onTimePct >= 80 ? 'bg-line-green' : d.onTimePct >= 50 ? 'bg-line-amber' : 'bg-line-red'}`} style={{ width: `${Math.max(d.onTimePct, 3)}%` }} />}
                </span>
                <span className="text-right whitespace-nowrap">
                  {d.onTimePct != null ? <b>{d.onTimePct}%</b> : <span className="text-muted">no data</span>}
                  {d.overdue > 0 && <span className="block text-xs font-semibold text-line-red">{d.overdue} overdue</span>}
                </span>
              </div>
            ))}
          </div>
          <table className="mt-6 w-full text-sm">
            <thead className="text-left text-muted"><tr className="border-b border-rule"><th className="py-2 font-semibold">Department</th><th className="py-2 text-right font-semibold">Docs this month</th><th className="py-2 text-right font-semibold">Deadlines</th><th className="py-2 text-right font-semibold">Done</th></tr></thead>
            <tbody>
              {s.perDepartment.map((d) => (
                <tr key={d.id} className="border-b border-rule last:border-0">
                  <td className="py-2">{d.name}</td><td className="py-2 text-right tabular-nums">{d.documentsThisMonth}</td>
                  <td className="py-2 text-right tabular-nums">{d.deadlines}</td><td className="py-2 text-right tabular-nums">{d.done}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <div className="grid gap-6 content-start">
          <Card>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Escalations</h2>
              <Link to="/escalations" className="text-sm font-semibold text-line-blue hover:underline">See all</Link>
            </div>
            {s.escalations.length === 0 ? <p className="mt-2 text-muted">Nothing overdue.</p> : (
              <ul className="mt-3 divide-y divide-rule">
                {s.escalations.slice(0, 5).map((d) => (
                  <li key={d.id} className="py-3">
                    <p className="font-semibold">{d.obligation}</p>
                    <p className="text-sm text-muted">{d.department && d.department.name} · due {formatDate(d.dueDate)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <h2 className="text-lg font-bold mb-3">Documents by status</h2>
            <div className="flex h-3 overflow-hidden rounded-full bg-panel" aria-hidden="true">
              {STATUS_ORDER.map(([k, , c]) => s.statusCounts[k] ? <span key={k} className={c} style={{ width: `${(s.statusCounts[k] / totalDocs) * 100}%` }} /> : null)}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
              {STATUS_ORDER.filter(([k]) => k !== 'ocr_done').map(([k, label, c]) => (
                <li key={k} className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${c}`} />{label}: <b>{(s.statusCounts[k] || 0) + (k === 'received' ? (s.statusCounts.ocr_done || 0) : 0)}</b></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
