const express = require('express');
const { z } = require('zod');
const { asyncHandler, HttpError, requireUser, mongoose, models } = require('@metrodocs/shared');
const { deadlineScope } = require('../access');
const { deadlineItem, startOfTodayUtc } = require('../serializers');
const { emitTo } = require('../realtime');

const { Deadline, User } = models;
const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Must be a valid id');
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const listQuery = z.object({
  status: z.enum(['open', 'done', 'overdue']).optional(),
  department: objectId.optional(),
  from: day.optional(),
  to: day.optional(),
});

const patchBody = z.object({
  status: z.enum(['open', 'done']).optional(),
  assignedTo: objectId.nullable().optional(),
}).refine((b) => b.status !== undefined || b.assignedTo !== undefined, 'Send status or assignedTo');

module.exports = function deadlineRoutes({ logger }) {
  const router = express.Router();
  router.use(requireUser);

  // GET /deadlines?status=open|done|overdue&department=&from=&to=   (compliance calendar)
  router.get('/', asyncHandler(async (req, res) => {
    const q = listQuery.parse(req.query);
    const filter = { ...deadlineScope(req.user) };
    if (q.department && !filter.department) filter.department = new mongoose.Types.ObjectId(q.department);
    const today = startOfTodayUtc();
    if (q.status === 'done') filter.status = 'done';
    if (q.status === 'open') { filter.status = { $ne: 'done' }; filter.dueDate = { $gte: today }; }
    if (q.status === 'overdue') { filter.status = { $ne: 'done' }; filter.dueDate = { $lt: today }; }
    if (q.from || q.to) {
      filter.dueDate = { ...(filter.dueDate || {}) };
      if (q.from) filter.dueDate.$gte = new Date(`${q.from}T00:00:00Z`);
      if (q.to) filter.dueDate.$lte = new Date(`${q.to}T23:59:59Z`);
    }

    const rows = await Deadline.find(filter).sort({ dueDate: 1 }).limit(200)
      .populate('department', 'name code').populate('document', 'title status').populate('assignedTo', 'name').lean();
    // Managers never see deadlines of documents still waiting for review.
    const visible = req.user.role === 'manager' ? rows.filter((d) => d.document && d.document.status === 'processed') : rows;
    res.json({ deadlines: visible.map(deadlineItem) });
  }));

  // PATCH /deadlines/:id  { status?: 'open'|'done', assignedTo?: userId|null }
  router.patch('/:id', asyncHandler(async (req, res) => {
    objectId.parse(req.params.id);
    const body = patchBody.parse(req.body);
    const deadline = await Deadline.findById(req.params.id);
    if (!deadline) throw new HttpError(404, 'Deadline not found');

    const ownsDept = req.user.role === 'manager' && deadline.department.toString() === req.user.department;
    if (req.user.role !== 'admin' && !ownsDept) throw new HttpError(403, 'Only the department manager or an admin can change this deadline');

    if (body.assignedTo !== undefined) {
      if (body.assignedTo) {
        const assignee = await User.findOne({ _id: body.assignedTo, isActive: true }).select('department').lean();
        if (!assignee) throw new HttpError(400, 'User not found');
        if (String(assignee.department) !== deadline.department.toString()) throw new HttpError(400, 'Assign to someone in the same department');
      }
      deadline.assignedTo = body.assignedTo;
    }
    if (body.status === 'done') {
      deadline.status = 'done'; deadline.completedAt = new Date(); deadline.completedBy = req.user.id;
    } else if (body.status === 'open') {
      deadline.status = 'open'; deadline.completedAt = undefined; deadline.completedBy = undefined;
    }
    await deadline.save();
    await deadline.populate([{ path: 'department', select: 'name code' }, { path: 'document', select: 'title' }, { path: 'assignedTo', select: 'name' }]);

    const item = deadlineItem(deadline);
    emitTo([`dept:${deadline.department._id}`, 'staff'], 'deadline:updated', item);
    logger.info({ deadlineId: req.params.id, by: req.user.id, status: item.status }, 'Deadline updated');
    res.json({ deadline: item });
  }));

  return router;
};
