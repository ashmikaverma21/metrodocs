// The document's journey drawn as a small metro line: received -> read -> AI -> done.
const STEPS = [
  { key: 'received', label: 'Received' },
  { key: 'ocr', label: 'Read' },
  { key: 'ai', label: 'AI' },
  { key: 'done', label: 'Routed' },
];

function progress(status) {
  switch (status) {
    case 'received': return 1;
    case 'ocr_done': return 2;
    case 'needs_review': return 3;
    case 'processed': return 4;
    default: return 0;
  }
}

// Which dot turns red when a document failed: the step that gave up.
const FAILED_AT = { 'q.ocr': 1, 'q.ai': 2, 'q.notifier': 3 };

export default function PipelineSteps({ status, failedQueue, failureReason, compact = false }) {
  const failed = status === 'failed';
  const reached = failed ? (FAILED_AT[failedQueue] ?? 1) : progress(status);
  return (
    <div className="flex items-center" aria-label={`Pipeline: ${status}`} title={failed && failureReason ? failureReason : undefined}>
      {STEPS.map((s, i) => {
        const done = i < reached;
        const active = i === reached && !failed && status !== 'processed';
        const colour = failed && i === reached ? 'bg-line-red border-line-red'
          : done ? 'bg-line-green border-line-green'
          : active ? 'bg-white border-line-amber animate-pulse' : 'bg-white border-rule';
        return (
          <div key={s.key} className="flex items-center">
            <div className="flex flex-col items-center">
              <span className={`h-3.5 w-3.5 rounded-full border-[3px] ${colour}`} />
              {!compact && <span className="mt-1 text-[11px] text-muted">{s.label}</span>}
            </div>
            {i < STEPS.length - 1 && (
              <span className={`mx-1 h-1 ${compact ? 'w-5' : 'w-10'} rounded ${i < reached - 1 ? 'bg-line-green' : 'bg-rule'} ${compact ? '' : 'mb-4'}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}
