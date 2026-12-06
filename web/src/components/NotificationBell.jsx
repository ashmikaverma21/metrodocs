// Bell icon with unread count. Rings live when the notifier creates a notification.
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { useSocketEvent } from '../realtime/SocketProvider';
import { useToast } from './Toasts';
import { timeAgo } from './ui';

const TYPE_DOT = {
  new_document: 'bg-line-blue', needs_review: 'bg-line-amber', deadline_reminder: 'bg-line-amber',
  overdue: 'bg-line-red', escalation: 'bg-line-red', document_failed: 'bg-line-red',
};

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const { data } = useQuery({ queryKey: ['notifications'], queryFn: () => api.get('/notifications').then((r) => r.data) });

  useSocketEvent('notification:new', (n) => {
    qc.invalidateQueries({ queryKey: ['notifications'] });
    toast(n.title, n.type === 'overdue' || n.type === 'escalation' ? 'error' : 'info');
  });

  useEffect(() => {
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  async function openNotification(n) {
    if (!n.read) await api.patch(`/notifications/${n.id}/read`).catch(() => {});
    qc.invalidateQueries({ queryKey: ['notifications'] });
    setOpen(false);
    if (n.documentId) navigate(`/documents/${n.documentId}`);
  }

  async function readAll() {
    await api.post('/notifications/read-all').catch(() => {});
    qc.invalidateQueries({ queryKey: ['notifications'] });
  }

  const unread = data ? data.unread : 0;
  const list = data ? data.notifications : [];

  return (
    <div className="relative" ref={box}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-lg p-2 hover:bg-panel focus:outline-none focus-visible:ring-2 focus-visible:ring-line-blue"
        aria-label={`Notifications, ${unread} unread`}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-5 rounded-full bg-line-red px-1.5 text-center text-[11px] font-bold leading-5 text-white">{unread > 99 ? '99+' : unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-rule bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-rule px-4 py-3">
            <span className="font-bold">Notifications</span>
            {unread > 0 && <button onClick={readAll} className="text-sm font-semibold text-line-blue hover:underline">Mark all read</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {list.length === 0 && <li className="p-6 text-center text-sm text-muted">You are all caught up</li>}
            {list.map((n) => (
              <li key={n.id}>
                <button onClick={() => openNotification(n)} className={`flex w-full gap-3 px-4 py-3 text-left hover:bg-panel ${n.read ? '' : 'bg-blue-50/60'}`}>
                  <span className={`mt-1.5 h-2.5 w-2.5 flex-none rounded-full ${TYPE_DOT[n.type] || 'bg-muted'}`} />
                  <span className="min-w-0">
                    <span className={`block text-sm ${n.read ? '' : 'font-semibold'}`}>{n.title}</span>
                    {n.body && <span className="block text-xs text-muted mt-0.5 line-clamp-2">{n.body}</span>}
                    <span className="block text-xs text-muted mt-1">{timeAgo(n.createdAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
