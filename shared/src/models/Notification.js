// In-app notifications (the bell icon). Created by the notifier worker in Phase 6.
const { mongoose } = require('../db');

const NotificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['new_document', 'needs_review', 'deadline_reminder', 'overdue', 'escalation', 'document_failed'], required: true },
    title: { type: String, required: true },
    body: String,
    document: { type: mongoose.Schema.Types.ObjectId, ref: 'Document' },
    deadline: { type: mongoose.Schema.Types.ObjectId, ref: 'Deadline' },
    dedupeKey: { type: String, unique: true, sparse: true }, // stops duplicate alerts on event redelivery
    emailedAt: Date, // set once the email copy is sent, so a retry never emails twice
    read: { type: Boolean, default: false },
    readAt: Date,
  },
  { timestamps: true }
);

NotificationSchema.index({ user: 1, read: 1, createdAt: -1 });

module.exports = mongoose.models.Notification || mongoose.model('Notification', NotificationSchema);
