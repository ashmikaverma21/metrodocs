const express = require('express');
const { z } = require('zod');
const { asyncHandler, HttpError, requireUser, models } = require('@metrodocs/shared');

const { Notification } = models;

module.exports = function notificationRoutes() {
  const router = express.Router();
  router.use(requireUser);

  // GET /notifications?unread=true
  router.get('/', asyncHandler(async (req, res) => {
    const filter = { user: req.user.id };
    if (req.query.unread === 'true') filter.read = false;
    const [items, unread] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ user: req.user.id, read: false }),
    ]);
    res.json({
      unread,
      notifications: items.map((n) => ({
        id: n._id.toString(), type: n.type, title: n.title, body: n.body || '',
        documentId: n.document ? n.document.toString() : null, deadlineId: n.deadline ? n.deadline.toString() : null,
        read: n.read, createdAt: n.createdAt,
      })),
    });
  }));

  router.patch('/:id/read', asyncHandler(async (req, res) => {
    z.string().regex(/^[a-f0-9]{24}$/i).parse(req.params.id);
    const r = await Notification.updateOne({ _id: req.params.id, user: req.user.id }, { $set: { read: true, readAt: new Date() } });
    if (!r.matchedCount) throw new HttpError(404, 'Notification not found');
    res.json({ ok: true });
  }));

  router.post('/read-all', asyncHandler(async (req, res) => {
    const r = await Notification.updateMany({ user: req.user.id, read: false }, { $set: { read: true, readAt: new Date() } });
    res.json({ updated: r.modifiedCount });
  }));

  return router;
};
