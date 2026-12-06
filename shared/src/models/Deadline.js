// A compliance obligation the AI found in a document. Its own collection because it
// has its own lifecycle (open -> done / overdue) and its own queries (calendar, reminders).
const { mongoose } = require('../db');

const DeadlineSchema = new mongoose.Schema(
  {
    document: { type: mongoose.Schema.Types.ObjectId, ref: 'Document', required: true, index: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true },
    obligation: { type: String, required: true },   // "Submit inspection report to CMRS"
    dueDate: { type: Date, required: true },
    sourceQuote: String,       // exact line from the document, so a human can verify it
    verified: { type: Boolean, default: false }, // true if sourceQuote really appears in the text
    status: { type: String, enum: ['open', 'done', 'overdue'], default: 'open' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    completedAt: Date,
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    remindersSent: [{ at: Date, kind: { type: String, enum: ['upcoming', 'overdue', 'escalation'] }, _id: false }],
  },
  { timestamps: true }
);

DeadlineSchema.index({ department: 1, dueDate: 1 }); // compliance calendar
DeadlineSchema.index({ status: 1, dueDate: 1 });     // reminder job

module.exports = mongoose.models.Deadline || mongoose.model('Deadline', DeadlineSchema);
