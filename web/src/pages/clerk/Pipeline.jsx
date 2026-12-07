// Every document and where it is in the pipeline, updating live.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../api/client';
import { useSocketEvent } from '../../realtime/SocketProvider';
import { PageHeader, Card, StatusPill, PriorityPill, Spinner, ErrorBox, Empty, Button, timeAgo, typeLabel } from '../../components/ui';
import PipelineSteps from '../../components/PipelineSteps';

const TABS = [
  { key: '', label: 'All' },
  { key: 'needs_review', label: 'Needs review' },
  { key: 'processed', label: 'Processed' },
  { key: 'failed', label: 'Failed' },
];

export default function Pipeline() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const qc = useQueryClient();
  const key = ['documents', 'pipeline', status, page];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get('/documents', { params: { status: status || undefined, page, limit: 20 } }).then((r) => r.data),
    placeholderData: keepPreviousData,
  });

  // Live: patch the row in place; a document we have not seen yet means a refetch.
  useSocketEvent('document:updated', (doc) => {
    let found = false;
    qc.setQueriesData({ queryKey: ['documents', 'pipeline'] }, (old) => {
      if (!old) return old;
      const documents = old.documents.map((d) => (d.id === doc.id ? ((found = true), { ...d, ...doc }) : d));
      return { ...old, documents };
    });
    if (!found) qc.invalidateQueries({ queryKey: ['documents', 'pipeline'] });
  });

  return (
    <>
      <PageHeader title="Pipeline status" subtitle="Every document and its progress, live." />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={status === t.key} onClick={() => { setStatus(t.key); setPage(1); }}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${status === t.key ? 'border-line-blue bg-blue-50 text-line-blue' : 'border-rule hover:bg-panel'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {q.isLoading && <Spinner />}
      {q.isError && <ErrorBox error={errorMessage(q.error)} onRetry={q.refetch} />}
      {q.data && q.data.documents.length === 0 && <Empty title="No documents here yet">Upload a file and it will appear here within seconds.</Empty>}
      {q.data && q.data.documents.length > 0 && (
        <Card className="p-0 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-muted">
              <tr className="border-b border-rule">
                <th className="px-5 py-3 font-semibold">Document</th>
                <th className="px-3 py-3 font-semibold">Progress</th>
                <th className="px-3 py-3 font-semibold">Type</th>
                <th className="px-3 py-3 font-semibold">Departments</th>
                <th className="px-3 py-3 font-semibold">Priority</th>
                <th className="px-5 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {q.data.documents.map((d) => (
                <tr key={d.id} className="border-b border-rule last:border-0 hover:bg-panel/60">
                  <td className="px-5 py-3">
                    <Link to={`/documents/${d.id}`} className="font-semibold hover:text-line-blue">{d.title}</Link>
                    <div className="text-xs text-muted">{d.source === 'email' ? 'Email' : 'Upload'} · {timeAgo(d.createdAt)}</div>
                  </td>
                  <td className="px-3 py-3"><PipelineSteps status={d.status} failedQueue={d.failedQueue} failureReason={d.failureReason} compact /></td>
                  <td className="px-3 py-3 capitalize">{d.docType ? typeLabel(d.docType) : <span className="text-muted">…</span>}</td>
                  <td className="px-3 py-3">{d.departments.length ? d.departments.map((x) => x.code).join(', ') : <span className="text-muted">…</span>}</td>
                  <td className="px-3 py-3"><PriorityPill priority={d.priority} /></td>
                  <td className="px-5 py-3"><StatusPill status={d.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {q.data && q.data.pages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-3 text-sm">
          <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <span className="text-muted">Page {q.data.page} of {q.data.pages}</span>
          <Button disabled={page >= q.data.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      )}
    </>
  );
}
