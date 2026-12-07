// The exact JSON shapes the frontend receives, in one place.
const startOfTodayUtc = () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d; };

const dept = (d) => (d && d._id ? { id: d._id.toString(), name: d.name, code: d.code } : d ? { id: d.toString() } : null);

function deadlineStatus(d) {
  if (d.status === 'done') return 'done';
  return new Date(d.dueDate) < startOfTodayUtc() ? 'overdue' : 'open';
}

function documentListItem(doc, deadlineCount = 0) {
  return {
    id: doc._id.toString(),
    title: doc.title,
    status: doc.status,
    source: doc.source,
    docType: doc.docType || null,
    priority: doc.priority || null,
    language: doc.language || null,
    departments: (doc.departments || []).map(dept),
    summaryPreview: doc.summary && doc.summary.en ? doc.summary.en.slice(0, 2) : [],
    confidence: doc.confidence ?? null,
    deadlineCount,
    createdAt: doc.createdAt,
    processedAt: doc.processedAt || null,
    failedQueue: doc.failedQueue || null,
    failureReason: doc.failureReason || null,
    lastStep: doc.timeline && doc.timeline.length ? doc.timeline[doc.timeline.length - 1] : null,
  };
}

function deadlineItem(d) {
  return {
    id: d._id.toString(),
    obligation: d.obligation,
    dueDate: d.dueDate,
    status: deadlineStatus(d),
    verified: d.verified,
    sourceQuote: d.sourceQuote,
    department: dept(d.department),
    document: d.document && d.document._id ? { id: d.document._id.toString(), title: d.document.title } : d.document ? { id: d.document.toString() } : null,
    assignedTo: d.assignedTo && d.assignedTo._id ? { id: d.assignedTo._id.toString(), name: d.assignedTo.name } : null,
    completedAt: d.completedAt || null,
  };
}

function documentDetail(doc, deadlines, fileUrl) {
  return {
    ...documentListItem(doc, deadlines.length),
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    pageCount: doc.pageCount || null,
    textMethod: doc.textMethod || null,
    summary: doc.summary || { en: [], ml: [] },
    tags: doc.tags || [],
    reviewReasons: doc.reviewReasons || [],
    timeline: doc.timeline || [],
    deadlines: deadlines.map(deadlineItem),
    fileUrl, // short-lived signed link to the original file
  };
}

module.exports = { documentListItem, documentDetail, deadlineItem, deadlineStatus, startOfTodayUtc };
