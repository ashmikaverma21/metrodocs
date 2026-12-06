// Daily compliance job:
//   1. upcoming   - deadline within N days: remind the assignee and department managers
//   2. overdue    - past due and not done: mark overdue, tell managers and the assignee
//   3. escalation - overdue for M days: tell the director(s) and the department head
// Each kind is sent once per deadline (remindersSent), so the job can run any number of times.
const { models, todayInIndia } = require('@metrodocs/shared');

const { Deadline, User, Department } = models;
const DAY = 86400000;
const fmt = (d) => d.toISOString().slice(0, 10);

async function managersOf(departmentId) {
  return User.find({ role: 'manager', department: departmentId, isActive: true }).select('name email').lean();
}

async function runReminderJobs({ notifier, logger, daysBefore = 3, escalateAfterDays = 2 }) {
  const today = new Date(`${todayInIndia()}T00:00:00Z`);
  const counts = { upcoming: 0, overdue: 0, escalation: 0, errors: 0 };

  async function each(filter, kind, work) {
    const rows = await Deadline.find({ ...filter, status: { $ne: 'done' }, 'remindersSent.kind': { $ne: kind } })
      .populate('document', 'title status').populate('assignedTo', 'name email').lean();
    for (const d of rows) {
      if (!d.document || d.document.status !== 'processed') continue; // not visible to managers yet
      try {
        await work(d);
        await Deadline.updateOne({ _id: d._id }, { $push: { remindersSent: { at: new Date(), kind } } });
        counts[kind]++;
      } catch (err) {
        counts.errors++;
        logger.error({ deadlineId: d._id.toString(), kind, err: err.message }, 'Reminder failed');
      }
    }
  }

  await each({ dueDate: { $gte: today, $lte: new Date(today.getTime() + daysBefore * DAY) } }, 'upcoming', async (d) => {
    const users = [...(await managersOf(d.department)), ...(d.assignedTo ? [d.assignedTo] : [])];
    await notifier.notifyUsers({
      users, type: 'deadline_reminder', document: d.document._id, deadline: d._id, dedupeBase: `${d._id}:upcoming`,
      title: `Due ${fmt(d.dueDate)}: ${d.obligation}`, body: `From "${d.document.title}".`,
    });
  });

  await each({ dueDate: { $lt: today } }, 'overdue', async (d) => {
    await Deadline.updateOne({ _id: d._id, status: { $ne: 'done' } }, { $set: { status: 'overdue' } });
    const users = [...(await managersOf(d.department)), ...(d.assignedTo ? [d.assignedTo] : [])];
    await notifier.notifyUsers({
      users, type: 'overdue', document: d.document._id, deadline: d._id, dedupeBase: `${d._id}:overdue`,
      title: `Overdue since ${fmt(d.dueDate)}: ${d.obligation}`, body: `From "${d.document.title}". Mark it done once completed.`,
    });
  });

  await each({ dueDate: { $lt: new Date(today.getTime() - escalateAfterDays * DAY) } }, 'escalation', async (d) => {
    const dept = await Department.findById(d.department).select('name headUser').lean();
    const directors = await User.find({ role: 'director', isActive: true }).select('name email').lean();
    const head = dept && dept.headUser ? await User.find({ _id: dept.headUser, isActive: true }).select('name email').lean() : [];
    const days = Math.floor((today - new Date(d.dueDate)) / DAY);
    await notifier.notifyUsers({
      users: [...directors, ...head], type: 'escalation', document: d.document._id, deadline: d._id, dedupeBase: `${d._id}:escalation`,
      title: `Escalation: ${dept ? dept.name : 'A department'} is ${days} days late`, body: `${d.obligation} (due ${fmt(d.dueDate)}, from "${d.document.title}").`,
    });
  });

  logger.info(counts, 'Reminder run finished');
  return counts;
}

module.exports = { runReminderJobs };
