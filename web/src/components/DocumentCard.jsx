// A document in a list: title, labels, the first summary points and its deadlines.
import { Link } from 'react-router-dom';
import { PriorityPill, Tag, timeAgo, typeLabel } from './ui';

export default function DocumentCard({ doc }) {
  return (
    <Link to={`/documents/${doc.id}`} className="block rounded-xl border border-rule bg-white p-5 transition hover:border-line-blue hover:shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-bold leading-snug">{doc.title}</p>
          <p className="mt-0.5 text-sm text-muted capitalize">{typeLabel(doc.docType)} · {doc.source === 'email' ? 'by email' : 'uploaded'} {timeAgo(doc.createdAt)}</p>
        </div>
        <div className="flex items-center gap-2">
          {doc.deadlineCount > 0 && <span className="whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">{doc.deadlineCount} deadline{doc.deadlineCount > 1 ? 's' : ''}</span>}
          <PriorityPill priority={doc.priority} />
        </div>
      </div>
      {doc.summaryPreview.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink/80">{doc.summaryPreview.map((p) => <li key={p}>{p}</li>)}</ul>
      )}
      {doc.departments.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">{doc.departments.map((d) => <Tag key={d.id}>{d.name}</Tag>)}</div>
      )}
    </Link>
  );
}
