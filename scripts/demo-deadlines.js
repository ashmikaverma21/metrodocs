// Adds two clearly marked DEMO deadlines so reminders can be seen today:
// one due in 2 days (upcoming reminder) and one 4 days overdue (overdue + escalation).
// Usage: npm run demo:deadlines          remove them: npm run demo:deadlines -- --remove
const { config, createLogger, connectMongo, mongoose, models, todayInIndia } = require('@metrodocs/shared');

const log = createLogger('demo');
const DAY = 86400000;

(async () => {
  await connectMongo(config.required('MONGO_URL'), log);
  const { Deadline, Document } = models;

  if (process.argv.includes('--remove')) {
    const r = await Deadline.deleteMany({ obligation: /^DEMO: / });
    log.info({ removed: r.deletedCount }, 'Demo deadlines removed');
    return mongoose.disconnect();
  }

  const doc = await Document.findOne({ status: 'processed', 'departments.0': { $exists: true } }).sort({ createdAt: 1 }).lean();
  if (!doc) throw new Error('No processed document yet: upload the sample safety notice first');

  const today = new Date(`${todayInIndia()}T00:00:00Z`);
  const made = await Deadline.insertMany([
    { document: doc._id, department: doc.departments[0], obligation: 'DEMO: Submit monthly fire-safety checklist',
      dueDate: new Date(today.getTime() + 2 * DAY), sourceQuote: 'Demo deadline created for testing reminders', verified: false },
    { document: doc._id, department: doc.departments[0], obligation: 'DEMO: Send escalator inspection certificate',
      dueDate: new Date(today.getTime() - 4 * DAY), sourceQuote: 'Demo deadline created for testing reminders', verified: false },
  ]);
  log.info({ document: doc.title, ids: made.map((d) => d._id.toString()) }, 'Two demo deadlines added (due in 2 days, and 4 days overdue)');
  await mongoose.disconnect();
})().catch(async (err) => { log.error({ err: err.message }, 'Demo setup failed'); await mongoose.disconnect(); process.exit(1); });
