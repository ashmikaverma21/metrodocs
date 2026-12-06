// Documents the AI was unsure about. The clerk picks the right departments and confirms.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../api/client';
import { useSocketEvent } from '../../realtime/SocketProvider';
import { useToast } from '../../components/Toasts';
import { PageHeader, Card, Spinner, ErrorBox, Empty, Button, PriorityPill, timeAgo, typeLabel } from '../../components/ui';

function ReviewCard({ doc, departments, onDone }) {
  const [picked, setPicked] = useState(() => new Set(doc.departments.map((d) => d.id)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();

  const toggle = (id) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function confirm() {
    if (!picked.size) return setError('Pick at least one department');
    setBusy(true);
    setError('');
    try {
      await api.post(`/documents/${doc.id}/review`, { departments: [...picked] });
      toast(`Confirmed: ${doc.title}`, 'success');
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/documents/${doc.id}`} className="text-lg font-bold hover:text-line-blue">{doc.title}</Link>
          <p className="text-sm text-muted capitalize">{typeLabel(doc.docType)} · AI confidence {doc.confidence != null ? Math.round(doc.confidence * 100) : '?'}% · {timeAgo(doc.createdAt)}</p>
        </div>
        <PriorityPill priority={doc.priority} />
      </div>

      {doc.reviewReasons.length > 0 && (
        <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="font-semibold">Why it needs you: </span>{doc.reviewReasons.join('; ')}
        </div>
      )}
      {doc.summaryPreview.length > 0 && (
        <ul className="mt-3 list-disc pl-5 text-sm text-muted">{doc.summaryPreview.map((p) => <li key={p}>{p}</li>)}</ul>
      )}

      <fieldset className="mt-4">
        <legend className="text-sm font-semibold mb-2">Route to</legend>
        <div className="flex flex-wrap gap-2">
          {departments.map((d) => (
            <label key={d.id} className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold ${picked.has(d.id) ? 'border-line-blue bg-blue-50 text-line-blue' : 'border-rule hover:bg-panel'}`}>
              <input type="checkbox" className="sr-only" checked={picked.has(d.id)} onChange={() => toggle(d.id)} />
              {d.name}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p className="mt-2 text-sm text-line-red" role="alert">{error}</p>}
      <div className="mt-4 flex gap-2">
        <Button variant="primary" onClick={confirm} disabled={busy}>{busy ? 'Confirming…' : 'Confirm and route'}</Button>
        <Link to={`/documents/${doc.id}`}><Button>Read document</Button></Link>
      </div>
    </Card>
  );
}

export default function ReviewQueue() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['documents', 'review'], queryFn: () => api.get('/documents/review').then((r) => r.data.documents) });
  const depts = useQuery({ queryKey: ['departments'], queryFn: () => api.get('/departments').then((r) => r.data.departments), staleTime: 300000 });

  useSocketEvent('document:updated', (doc) => {
    if (doc.status === 'needs_review' || (q.data || []).some((d) => d.id === doc.id)) qc.invalidateQueries({ queryKey: ['documents', 'review'] });
  });

  return (
    <>
      <PageHeader title="Review queue" subtitle="The AI was not sure about these. Check the departments and confirm." />
      {(q.isLoading || depts.isLoading) && <Spinner />}
      {q.isError && <ErrorBox error={errorMessage(q.error)} onRetry={q.refetch} />}
      {q.data && depts.data && q.data.length === 0 && <Empty title="Nothing to review">Documents the AI is unsure about will appear here.</Empty>}
      <div className="grid gap-4">
        {q.data && depts.data && q.data.map((doc) => (
          <ReviewCard key={doc.id} doc={doc} departments={depts.data} onDone={() => qc.invalidateQueries({ queryKey: ['documents'] })} />
        ))}
      </div>
    </>
  );
}
