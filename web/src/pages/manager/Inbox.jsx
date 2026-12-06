// Manager's inbox: their department's processed documents, newest first, live.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { useSocketEvent } from '../../realtime/SocketProvider';
import { PageHeader, Spinner, ErrorBox, Empty, Button } from '../../components/ui';
import DocumentCard from '../../components/DocumentCard';

const PRIORITIES = ['', 'critical', 'high', 'medium', 'low'];

function Stat({ label, value, tone = '', to }) {
  const body = (
    <div className={`rounded-xl bg-panel px-4 py-3 ${to ? 'hover:ring-2 hover:ring-line-blue' : ''}`}>
      <div className="text-sm text-muted">{label}</div>
      <div className={`text-3xl font-extrabold ${tone}`}>{value ?? '…'}</div>
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

export default function Inbox() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);

  const docs = useQuery({
    queryKey: ['documents', 'inbox', priority, page],
    queryFn: () => api.get('/documents', { params: { priority: priority || undefined, page, limit: 10 } }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });
  const week = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const dueSoon = useQuery({ queryKey: ['deadlines', 'soon'], queryFn: () => api.get('/deadlines', { params: { status: 'open', to: week } }).then((r) => r.data.deadlines) });
  const overdue = useQuery({ queryKey: ['deadlines', 'overdue'], queryFn: () => api.get('/deadlines', { params: { status: 'overdue' } }).then((r) => r.data.deadlines) });

  useSocketEvent('document:updated', () => qc.invalidateQueries({ queryKey: ['documents', 'inbox'] }));
  useSocketEvent('deadline:updated', () => qc.invalidateQueries({ queryKey: ['deadlines'] }));

  return (
    <>
      <PageHeader title="Inbox" subtitle={`Documents routed to ${user.department ? user.department.name : 'your department'}.`} />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Documents" value={docs.data && docs.data.total} />
        <Stat label="Due in 7 days" value={dueSoon.data && dueSoon.data.length} tone="text-amber-700" to="/compliance" />
        <Stat label="Overdue" value={overdue.data && overdue.data.length} tone={overdue.data && overdue.data.length ? 'text-line-red' : ''} to="/compliance" />
      </div>

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter by priority">
        {PRIORITIES.map((p) => (
          <button key={p || 'all'} onClick={() => { setPriority(p); setPage(1); }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold capitalize ${priority === p ? 'border-line-blue bg-blue-50 text-line-blue' : 'border-rule hover:bg-panel'}`}>
            {p || 'All'}
          </button>
        ))}
      </div>

      {docs.isLoading && <Spinner />}
      {docs.isError && <ErrorBox error={errorMessage(docs.error)} onRetry={docs.refetch} />}
      {docs.data && docs.data.documents.length === 0 && <Empty title="Nothing here yet">New documents for your department will appear here as soon as they are processed.</Empty>}
      <div className="grid gap-3">{docs.data && docs.data.documents.map((d) => <DocumentCard key={d.id} doc={d} />)}</div>
      {docs.data && docs.data.pages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-muted">Page {docs.data.page} of {docs.data.pages}</span>
          <Button disabled={page >= docs.data.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </>
  );
}
