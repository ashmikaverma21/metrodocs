// Deadlines as a schedule: big hanging dates, the obligation, who owns it, and actions.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../api/client';
import { useToast } from './Toasts';
import { Button } from './ui';

const STATUS = { open: 'bg-blue-50 text-line-blue', done: 'bg-green-100 text-green-800', overdue: 'bg-red-100 text-red-700' };
const DAY = 86400000;

function daysFrom(due) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = new Date(due); d.setHours(0, 0, 0, 0);
  return Math.round((d - today) / DAY);
}

function when(d) {
  if (d.status === 'done') return 'Completed';
  const n = daysFrom(d.dueDate);
  if (n < 0) return `${-n} day${n === -1 ? '' : 's'} late`;
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  return `In ${n} days`;
}

function Row({ d, team, canEdit, onChanged }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const date = new Date(d.dueDate);

  async function patch(body) {
    setBusy(true);
    try {
      await api.patch(`/deadlines/${d.id}`, body);
      onChanged();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="grid grid-cols-[64px_minmax(0,1fr)] gap-4 py-4 sm:grid-cols-[72px_minmax(0,1fr)_auto]">
      <div className={`rounded-lg text-center py-2 ${d.status === 'overdue' ? 'bg-red-50 text-line-red' : 'bg-panel'}`}>
        <div className="text-2xl font-extrabold leading-none">{date.getDate()}</div>
        <div className="text-xs font-semibold uppercase">{date.toLocaleString('en-IN', { month: 'short' })}</div>
      </div>
      <div className="min-w-0">
        <p className="font-semibold">{d.obligation}</p>
        <p className="text-sm text-muted">
          {d.document && <Link to={`/documents/${d.document.id}`} className="hover:text-line-blue hover:underline">{d.document.title}</Link>}
          {d.department ? ` · ${d.department.name}` : ''}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
          <span className={`rounded-full px-2 py-0.5 font-semibold capitalize ${STATUS[d.status]}`}>{d.status}</span>
          <span className="font-semibold text-muted">{when(d)}</span>
          {!d.verified && <span className="font-semibold text-amber-700">source line not verified</span>}
        </div>
      </div>
      <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:justify-end">
        {canEdit && team ? (
          <select
            aria-label="Assign to"
            value={d.assignedTo ? d.assignedTo.id : ''}
            onChange={(e) => patch({ assignedTo: e.target.value || null })}
            disabled={busy}
            className="rounded-lg border border-rule bg-white px-2 py-2 text-sm"
          >
            <option value="">Unassigned</option>
            {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        ) : (
          d.assignedTo && <span className="text-sm text-muted">{d.assignedTo.name}</span>
        )}
        {canEdit && d.status !== 'done' && <Button onClick={() => patch({ status: 'done' })} disabled={busy}>Mark done</Button>}
        {canEdit && d.status === 'done' && <Button onClick={() => patch({ status: 'open' })} disabled={busy}>Reopen</Button>}
      </div>
    </li>
  );
}

export default function DeadlineList({ deadlines, team, canEdit, onChanged }) {
  return (
    <ul className="divide-y divide-rule">
      {deadlines.map((d) => <Row key={d.id} d={d} team={team} canEdit={canEdit} onChanged={onChanged} />)}
    </ul>
  );
}
