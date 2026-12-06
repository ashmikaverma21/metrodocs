// Admin's view of the pipeline: queue depths, failed documents with retry, dead-letter queue.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../api/client';
import { useSocketEvent } from '../../realtime/SocketProvider';
import { useToast } from '../../components/Toasts';
import { PageHeader, Card, Button, Spinner, ErrorBox, Empty, timeAgo } from '../../components/ui';

const LABEL = {
  'q.ocr': 'OCR', 'q.ai': 'AI analysis', 'q.notifier': 'Notifications', 'q.document.failed': 'Failure reports', 'q.dead': 'Dead-letter',
};

export default function SystemHealth() {
  const qc = useQueryClient();
  const toast = useToast();
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [busy, setBusy] = useState('');
  const q = useQuery({ queryKey: ['system'], queryFn: () => api.get('/admin/system').then((r) => r.data), refetchInterval: 5000 });
  useSocketEvent('document:updated', () => qc.invalidateQueries({ queryKey: ['system'] }));

  async function retry(id) {
    setBusy(id);
    try {
      await api.post(`/admin/documents/${id}/retry`);
      toast('Retry started', 'success');
      qc.invalidateQueries({ queryKey: ['system'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  }

  async function retryAll() {
    setBusy('all');
    try {
      const r = await api.post('/admin/documents/retry-failed');
      toast(`Restarted ${r.data.restarted} document(s)`, 'success');
      qc.invalidateQueries({ queryKey: ['system'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  }

  async function purge() {
    setBusy('purge');
    try {
      const r = await api.post('/admin/dead/purge');
      toast(`Cleared ${r.data.purged} message(s) from the dead-letter queue`, 'success');
      setConfirmPurge(false);
      qc.invalidateQueries({ queryKey: ['system'] });
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy('');
    }
  }

  if (q.isLoading) return <Spinner />;
  if (q.isError) return <ErrorBox error={errorMessage(q.error)} onRetry={q.refetch} />;
  const { queues, failedDocuments } = q.data;
  const main = queues.filter((x) => !x.name.endsWith('.retry'));
  const retryOf = (name) => queues.find((x) => x.name === `${name}.retry`);
  const dead = queues.find((x) => x.name === 'q.dead');
  const workersDown = main.filter((x) => x.name !== 'q.dead' && x.consumers === 0);

  return (
    <>
      <PageHeader title="System health" subtitle="Refreshes every 5 seconds." />
      {workersDown.length > 0 && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <b>No worker is listening on:</b> {workersDown.map((x) => LABEL[x.name] || x.name).join(', ')}. Messages will wait until the worker starts again.
        </div>
      )}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {main.map((x) => {
          const r = retryOf(x.name);
          const isDead = x.name === 'q.dead';
          return (
            <div key={x.name} className={`rounded-xl px-4 py-3 ${isDead && x.messages ? 'bg-red-50' : 'bg-panel'}`}>
              <div className="text-sm text-muted">{LABEL[x.name] || x.name}</div>
              <div className={`text-3xl font-extrabold ${isDead && x.messages ? 'text-line-red' : ''}`}>{x.messages ?? '?'}</div>
              <div className="text-xs text-muted">
                {isDead ? 'parked after 3 attempts' : `${x.consumers ?? 0} worker${x.consumers === 1 ? '' : 's'}${r && r.messages ? ` · ${r.messages} retrying` : ''}`}
              </div>
            </div>
          );
        })}
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Failed documents</h2>
          <div className="flex flex-wrap gap-2">
            {failedDocuments.length > 1 && <Button variant="primary" onClick={retryAll} disabled={busy === 'all'}>{busy === 'all' ? 'Restarting…' : `Retry all ${failedDocuments.length}`}</Button>}
            {dead && dead.messages > 0 && !confirmPurge && <Button variant="danger" onClick={() => setConfirmPurge(true)}>Clear dead-letter queue</Button>}
          </div>
        </div>
        {confirmPurge && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm">
            <p className="text-red-800">This permanently removes {dead.messages} stored failure message(s) from RabbitMQ. Failed documents stay listed below and can still be retried.</p>
            <div className="mt-2 flex gap-2">
              <Button variant="danger" onClick={purge} disabled={busy === 'purge'}>Yes, clear them</Button>
              <Button onClick={() => setConfirmPurge(false)}>Cancel</Button>
            </div>
          </div>
        )}
        {failedDocuments.length === 0 ? <Empty title="No failed documents">Anything that fails three times shows up here with a retry button.</Empty> : (
          <ul className="mt-3 divide-y divide-rule">
            {failedDocuments.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link to={`/documents/${d.id}`} className="font-semibold hover:text-line-blue">{d.title}</Link>
                  <p className="text-sm text-muted">{d.failureReason || 'Unknown error'} · {timeAgo(d.createdAt)}</p>
                </div>
                <Button variant="primary" onClick={() => retry(d.id)} disabled={busy === d.id}>{busy === d.id ? 'Starting…' : `Retry from ${d.failedQueue === 'q.ai' ? 'AI' : 'OCR'}`}</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
