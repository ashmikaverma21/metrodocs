// Drag-and-drop upload. Each file shows its own progress, then follows the pipeline live.
import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { api, errorMessage } from '../../api/client';
import { useSocketEvent } from '../../realtime/SocketProvider';
import { PageHeader, Card, StatusPill } from '../../components/ui';
import PipelineSteps from '../../components/PipelineSteps';

const ACCEPT = { 'application/pdf': ['.pdf'], 'image/png': ['.png'], 'image/jpeg': ['.jpg', '.jpeg'] };
const MAX = 20 * 1024 * 1024;
const kb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

export default function Upload() {
  const [items, setItems] = useState([]);
  const qc = useQueryClient();

  const update = (key, patch) => setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));

  // Live: move each uploaded file along the pipeline as events arrive.
  useSocketEvent('document:updated', (doc) => {
    setItems((list) => list.map((i) => (i.documentId === doc.id ? { ...i, status: doc.status } : i)));
  });

  const uploadOne = useCallback(async (item) => {
    const form = new FormData();
    form.append('file', item.file);
    try {
      const res = await api.post('/documents', form, {
        onUploadProgress: (e) => e.total && update(item.key, { progress: Math.round((e.loaded / e.total) * 100) }),
      });
      update(item.key, { state: 'received', documentId: res.data.document.id, status: res.data.document.status, progress: 100 });
      qc.invalidateQueries({ queryKey: ['documents'] });
    } catch (err) {
      if (err.response && err.response.status === 409) {
        const d = err.response.data.document;
        update(item.key, { state: 'duplicate', documentId: d && d.id, status: d && d.status, message: 'Already uploaded earlier' });
      } else {
        update(item.key, { state: 'error', message: errorMessage(err) });
      }
    }
  }, [qc]);

  const onDrop = useCallback(async (accepted, rejected) => {
    const fresh = accepted.map((file) => ({ key: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`, file, name: file.name, size: file.size, state: 'uploading', progress: 0 }));
    const bad = rejected.map(({ file, errors }) => ({
      key: `${file.name}-rejected-${Math.random()}`, name: file.name, size: file.size, state: 'error',
      message: errors[0] && errors[0].code === 'file-too-large' ? 'Larger than 20 MB' : 'Only PDF, PNG or JPEG files',
    }));
    setItems((list) => [...fresh, ...bad, ...list]);
    for (const item of fresh) await uploadOne(item); // one at a time keeps the order clear
  }, [uploadOne]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept: ACCEPT, maxSize: MAX, multiple: true });

  return (
    <>
      <PageHeader title="Upload documents" subtitle="PDFs or scans, in English or Malayalam. Each file is read, classified and routed automatically." />
      <div
        {...getRootProps()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-12 text-center transition ${isDragActive ? 'border-line-blue bg-blue-50' : 'border-rule hover:border-line-blue hover:bg-panel'}`}
      >
        <input {...getInputProps()} aria-label="Choose files to upload" />
        <svg className="mx-auto mb-3 text-line-blue" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5" /><path d="M12 3v12" />
        </svg>
        <p className="text-lg font-bold">{isDragActive ? 'Drop to upload' : 'Drop files here, or click to choose'}</p>
        <p className="text-sm text-muted mt-1">PDF, PNG or JPEG · up to 20 MB each · several at once</p>
      </div>

      {items.length > 0 && (
        <Card className="mt-6 p-0">
          <ul className="divide-y divide-rule">
            {items.map((i) => (
              <li key={i.key} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{i.name}</p>
                  <p className="text-xs text-muted">{kb(i.size)}{i.message ? ` · ${i.message}` : ''}</p>
                  {i.state === 'uploading' && (
                    <div className="mt-2 h-1.5 w-full max-w-xs rounded bg-panel"><div className="h-1.5 rounded bg-line-blue transition-all" style={{ width: `${i.progress}%` }} /></div>
                  )}
                </div>
                {i.status && <PipelineSteps status={i.status} />}
                <div className="flex items-center gap-3">
                  {i.state === 'error' && <span className="text-sm font-semibold text-line-red">Not uploaded</span>}
                  {i.state === 'uploading' && <span className="text-sm text-muted">Uploading {i.progress}%</span>}
                  {i.status && <StatusPill status={i.status} />}
                  {i.documentId && <Link to={`/documents/${i.documentId}`} className="text-sm font-semibold text-line-blue hover:underline">Open</Link>}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
