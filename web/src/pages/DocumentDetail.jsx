// One document: bilingual summary, deadlines with their source lines, timeline and the original.
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useSocket, useSocketEvent } from '../realtime/SocketProvider';
import { useToast } from '../components/Toasts';
import { Card, Button, StatusPill, PriorityPill, Tag, Spinner, ErrorBox, formatDate, formatDateTime, typeLabel } from '../components/ui';
import PipelineSteps from '../components/PipelineSteps';

const DL_STATUS = {
  open: 'bg-blue-50 text-line-blue',
  done: 'bg-green-100 text-green-800',
  overdue: 'bg-red-100 text-red-700',
};

function Deadline({ d, canEdit, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [showQuote, setShowQuote] = useState(false);
  const toast = useToast();
  async function setStatus(status) {
    setBusy(true);
    try {
      await api.patch(`/deadlines/${d.id}`, { status });
      onChanged();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{d.obligation}</p>
          <p className="text-sm text-muted">Due {formatDate(d.dueDate)} · {d.department ? d.department.name : ''}{d.assignedTo ? ` · ${d.assignedTo.name}` : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${DL_STATUS[d.status]}`}>{d.status}</span>
          {canEdit && d.status !== 'done' && <Button onClick={() => setStatus('done')} disabled={busy}>Mark done</Button>}
          {canEdit && d.status === 'done' && <Button onClick={() => setStatus('open')} disabled={busy}>Reopen</Button>}
        </div>
      </div>
      {d.sourceQuote && (
        <button onClick={() => setShowQuote((s) => !s)} className="mt-1 text-xs font-semibold text-line-blue hover:underline">
          {d.verified ? 'Found in document' : 'Not found word for word: check it'} · {showQuote ? 'hide line' : 'show line'}
        </button>
      )}
      {showQuote && (
        <blockquote className={`mt-2 border-l-4 pl-3 text-sm ${d.verified ? 'border-line-green' : 'border-line-amber'}`}>"{d.sourceQuote}"</blockquote>
      )}
    </li>
  );
}

export default function DocumentDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { socket } = useSocket();
  const qc = useQueryClient();
  const toast = useToast();
  const [lang, setLang] = useState('en');
  const q = useQuery({ queryKey: ['document', id], queryFn: () => api.get(`/documents/${id}`).then((r) => r.data.document) });

  // Ask the server for this document's live updates while the page is open.
  useEffect(() => {
    if (!socket) return undefined;
    socket.emit('document:subscribe', id);
    return () => socket.emit('document:unsubscribe', id);
  }, [socket, id]);
  useSocketEvent('document:updated', (doc) => { if (doc.id === id) qc.invalidateQueries({ queryKey: ['document', id] }); });
  useSocketEvent('deadline:updated', (d) => { if (d.document && d.document.id === id) qc.invalidateQueries({ queryKey: ['document', id] }); });

  async function openOriginal() {
    // Links expire after 5 minutes, so fetch a fresh one at the moment of opening.
    try {
      const fresh = await api.get(`/documents/${id}`);
      window.open(fresh.data.document.fileUrl, '_blank', 'noopener');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  async function retry() {
    try {
      await api.post(`/admin/documents/${id}/retry`);
      toast('Retry started', 'success');
      qc.invalidateQueries({ queryKey: ['document', id] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  if (q.isLoading) return <Spinner />;
  if (q.isError) return <ErrorBox error={errorMessage(q.error)} onRetry={q.refetch} />;
  const doc = q.data;
  const points = (doc.summary && doc.summary[lang]) || [];
  const canEdit = (dept) => user.role === 'admin' || (user.role === 'manager' && user.department && dept && user.department.id === dept.id);

  return (
    <>
      <button onClick={() => window.history.back()} className="text-sm font-semibold text-muted hover:text-ink">← Back</button>
      <div className="mt-2 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight">{doc.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusPill status={doc.status} />
            <PriorityPill priority={doc.priority} />
            {doc.docType && <Tag>{typeLabel(doc.docType)}</Tag>}
            {doc.departments.map((d) => <Tag key={d.id}>{d.name}</Tag>)}
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={openOriginal}>Open original</Button>
          {user.role === 'admin' && doc.status === 'failed' && <Button variant="primary" onClick={retry}>Retry processing</Button>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid gap-6 content-start">
          <Card>
            <div className="flex items-center justify-between gap-3 mb-3">
              <h2 className="text-lg font-bold">Summary</h2>
              <div className="flex rounded-lg border border-rule p-0.5 text-sm font-semibold" role="group" aria-label="Summary language">
                <button onClick={() => setLang('en')} className={`rounded-md px-3 py-1 ${lang === 'en' ? 'bg-line-blue text-white' : ''}`}>English</button>
                <button onClick={() => setLang('ml')} className={`rounded-md px-3 py-1 ml ${lang === 'ml' ? 'bg-line-blue text-white' : ''}`}>മലയാളം</button>
              </div>
            </div>
            {points.length ? (
              <ul className={`list-disc space-y-2 pl-5 ${lang === 'ml' ? 'ml' : ''}`}>{points.map((p) => <li key={p}>{p}</li>)}</ul>
            ) : (
              <p className="text-muted">{doc.status === 'failed' ? 'Processing failed before a summary was written.' : 'The summary appears here once the AI has read the document.'}</p>
            )}
            {doc.tags.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{doc.tags.map((t) => <Tag key={t}>{t}</Tag>)}</div>}
          </Card>

          <Card>
            <h2 className="text-lg font-bold">Deadlines</h2>
            {doc.deadlines.length === 0
              ? <p className="text-muted mt-2">No deadlines found in this document.</p>
              : <ul className="divide-y divide-rule">{doc.deadlines.map((d) => <Deadline key={d.id} d={d} canEdit={canEdit(d.department)} onChanged={() => q.refetch()} />)}</ul>}
          </Card>
        </div>

        <div className="grid gap-6 content-start">
          <Card>
            <h2 className="text-lg font-bold mb-4">Pipeline</h2>
            <PipelineSteps status={doc.status} failedQueue={doc.failedQueue} failureReason={doc.failureReason} />
            {doc.reviewReasons.length > 0 && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{doc.reviewReasons.join('; ')}</p>}
            {doc.failureReason && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{doc.failureReason}</p>}
            <ol className="mt-4 space-y-2 text-sm">
              {doc.timeline.map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className={`mt-1.5 h-2 w-2 flex-none rounded-full ${t.status === 'failed' ? 'bg-line-red' : 'bg-line-green'}`} />
                  <span><span className="font-semibold capitalize">{t.step}</span> · {formatDateTime(t.at)}{t.note ? <span className="block text-muted">{t.note}</span> : null}</span>
                </li>
              ))}
            </ol>
          </Card>
          <Card>
            <h2 className="text-lg font-bold mb-3">Details</h2>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted">File</dt><dd className="truncate">{doc.originalName}</dd>
              <dt className="text-muted">Source</dt><dd className="capitalize">{doc.source}</dd>
              <dt className="text-muted">Language</dt><dd>{{ en: 'English', ml: 'Malayalam', mixed: 'English and Malayalam' }[doc.language] || '…'}</dd>
              <dt className="text-muted">Read by</dt><dd>{doc.textMethod === 'vision' ? 'AI vision (scan)' : doc.textMethod === 'pdf-text' ? 'PDF text layer' : '…'}</dd>
              <dt className="text-muted">Pages</dt><dd>{doc.pageCount || '…'}</dd>
              <dt className="text-muted">AI confidence</dt><dd>{doc.confidence != null ? `${Math.round(doc.confidence * 100)}%` : '…'}</dd>
              <dt className="text-muted">Received</dt><dd>{formatDateTime(doc.createdAt)}</dd>
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}
