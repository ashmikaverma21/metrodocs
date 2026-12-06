// Small shared building blocks so every page looks the same.
export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="text-muted mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className = '' }) {
  return <div className={`rounded-xl border border-rule bg-white p-5 ${className}`}>{children}</div>;
}

export function Button({ children, variant = 'secondary', className = '', ...props }) {
  const styles = {
    primary: 'bg-line-blue text-white hover:bg-blue-700 border-line-blue',
    secondary: 'bg-white text-ink hover:bg-panel border-rule',
    danger: 'bg-white text-line-red hover:bg-red-50 border-red-200',
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-line-blue ${styles[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

const STATUS = {
  received: ['Received', 'bg-panel text-muted'],
  ocr_done: ['Reading done', 'bg-amber-100 text-amber-800'],
  processed: ['Processed', 'bg-green-100 text-green-800'],
  needs_review: ['Needs review', 'bg-amber-100 text-amber-800'],
  failed: ['Failed', 'bg-red-100 text-red-700'],
};
export function StatusPill({ status }) {
  const [label, cls] = STATUS[status] || [status, 'bg-panel text-muted'];
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>;
}

const PRIORITY = {
  critical: 'bg-red-100 text-red-700',
  high: 'bg-amber-100 text-amber-800',
  medium: 'bg-blue-50 text-line-blue',
  low: 'bg-panel text-muted',
};
export function PriorityPill({ priority }) {
  if (!priority) return null;
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${PRIORITY[priority]}`}>{priority}</span>;
}

export function Tag({ children }) {
  return <span className="inline-block rounded-full border border-rule px-2.5 py-0.5 text-xs font-medium text-muted">{children}</span>;
}

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="flex items-center gap-3 py-10 justify-center text-muted" role="status">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-rule border-t-line-blue" />
      {label}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
      <p className="font-semibold">Could not load this</p>
      <p className="text-sm mt-1">{error}</p>
      {onRetry && <Button className="mt-3" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Empty({ title, children }) {
  return (
    <div className="rounded-xl border border-dashed border-rule p-10 text-center">
      <p className="font-semibold">{title}</p>
      {children && <p className="text-muted text-sm mt-1">{children}</p>}
    </div>
  );
}

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const formatDate = (d) => (d ? dateFmt.format(new Date(d)) : '');
export const formatDateTime = (d) => (d ? timeFmt.format(new Date(d)) : '');

export function timeAgo(d) {
  if (!d) return '';
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return formatDate(d);
}

export const typeLabel = (t) => (t ? t.replace(/_/g, ' ') : 'Unclassified');
