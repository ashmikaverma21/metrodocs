const express = require('express');
const { asyncHandler, requireRole, models } = require('@metrodocs/shared');
const { deadlineItem, startOfTodayUtc } = require('../serializers');

const { Document, Deadline, Department } = models;

module.exports = function statsRoutes() {
  const router = express.Router();

  // GET /stats/overview  (director and admin): the numbers on the director's dashboard
  router.get('/overview', requireRole('director', 'admin'), asyncHandler(async (req, res) => {
    const today = startOfTodayUtc();
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const thirtyDaysAgo = new Date(today.getTime() - 30 * 86400000);

    const [docsThisMonth, statusRows, openDeadlines, overdueDeadlines, timing, byDept, departments, docsByDept, escalations] = await Promise.all([
      Document.countDocuments({ createdAt: { $gte: monthStart } }),
      Document.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      Deadline.countDocuments({ status: { $ne: 'done' }, dueDate: { $gte: today } }),
      Deadline.countDocuments({ status: { $ne: 'done' }, dueDate: { $lt: today } }),
      Document.aggregate([
        { $match: { processedAt: { $gte: thirtyDaysAgo } } },
        { $group: { _id: null, avgMs: { $avg: { $subtract: ['$processedAt', '$createdAt'] } }, n: { $sum: 1 } } },
      ]),
      Deadline.aggregate([{
        $group: {
          _id: '$department',
          total: { $sum: 1 },
          done: { $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] } },
          // completed by the end of the due day counts as on time
          onTime: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'done'] },
            { $lt: ['$completedAt', { $add: ['$dueDate', 86400000] }] }] }, 1, 0] } },
          overdue: { $sum: { $cond: [{ $and: [{ $ne: ['$status', 'done'] }, { $lt: ['$dueDate', today] }] }, 1, 0] } },
        },
      }]),
      Department.find().select('name code').sort({ name: 1 }).lean(),
      Document.aggregate([
        { $match: { createdAt: { $gte: monthStart } } },
        { $unwind: '$departments' },
        { $group: { _id: '$departments', n: { $sum: 1 } } },
      ]),
      Deadline.find({ status: { $ne: 'done' }, dueDate: { $lt: today } }).sort({ dueDate: 1 }).limit(20)
        .populate('department', 'name code').populate('document', 'title').populate('assignedTo', 'name').lean(),
    ]);

    const deadlineMap = new Map(byDept.map((r) => [String(r._id), r]));
    const docMap = new Map(docsByDept.map((r) => [String(r._id), r.n]));
    const perDepartment = departments.map((d) => {
      const r = deadlineMap.get(String(d._id)) || { total: 0, done: 0, onTime: 0, overdue: 0 };
      const judged = r.done + r.overdue; // deadlines whose outcome is known
      return {
        id: String(d._id), name: d.name, code: d.code,
        documentsThisMonth: docMap.get(String(d._id)) || 0,
        deadlines: r.total, done: r.done, onTime: r.onTime, overdue: r.overdue,
        onTimePct: judged ? Math.round((r.onTime / judged) * 100) : null,
      };
    });

    res.json({
      docsThisMonth,
      statusCounts: Object.fromEntries(statusRows.map((r) => [r._id, r.n])),
      openDeadlines,
      overdueDeadlines,
      avgProcessingSeconds: timing[0] ? Math.round(timing[0].avgMs / 1000) : null,
      processedLast30Days: timing[0] ? timing[0].n : 0,
      perDepartment,
      escalations: escalations.map(deadlineItem),
    });
  }));

  return router;
};
