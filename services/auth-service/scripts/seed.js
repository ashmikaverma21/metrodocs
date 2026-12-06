// Creates departments and one demo login per role. Safe to run again: it upserts.
// Run from the repo root: npm run seed
const bcrypt = require('bcryptjs');
const { config, createLogger, connectMongo, mongoose } = require('@metrodocs/shared');
const Department = require('../src/models/Department');
const User = require('../src/models/User');

const log = createLogger('seed');

const DEPARTMENTS = [
  { name: 'Engineering', code: 'ENG', keywords: ['drawing', 'design', 'civil', 'track', 'structure', 'signal'] },
  { name: 'Operations', code: 'OPS', keywords: ['timetable', 'station', 'train service', 'passenger', 'headway'] },
  { name: 'Maintenance', code: 'MNT', keywords: ['job card', 'rolling stock', 'brake', 'inspection', 'depot', 'spare'] },
  { name: 'Finance', code: 'FIN', keywords: ['invoice', 'payment', 'vendor', 'budget', 'tender', 'gst'] },
  { name: 'Safety', code: 'SAF', keywords: ['cmrs', 'safety', 'fire', 'audit', 'incident', 'hazard'] },
  { name: 'Human Resources', code: 'HR', keywords: ['policy', 'leave', 'training', 'recruitment', 'staff'] },
  { name: 'Records', code: 'REC', keywords: ['archive', 'register', 'file movement'] },
];

// Sample people for the demo. Managers become their department's escalation head.
const USERS = [
  { name: 'Admin', email: 'admin@metrodocs.dev', role: 'admin' },
  { name: 'K. Thomas', email: 'director@metrodocs.dev', role: 'director' },
  { name: 'S. Menon', email: 'clerk@metrodocs.dev', role: 'clerk', dept: 'REC' },
  { name: 'R. Nair', email: 'eng.manager@metrodocs.dev', role: 'manager', dept: 'ENG' },
  { name: 'A. Pillai', email: 'ops.manager@metrodocs.dev', role: 'manager', dept: 'OPS' },
  { name: 'M. Varghese', email: 'mnt.manager@metrodocs.dev', role: 'manager', dept: 'MNT' },
  { name: 'L. Joseph', email: 'fin.manager@metrodocs.dev', role: 'manager', dept: 'FIN' },
  { name: 'P. Kurian', email: 'saf.manager@metrodocs.dev', role: 'manager', dept: 'SAF' },
  { name: 'D. Krishnan', email: 'hr.manager@metrodocs.dev', role: 'manager', dept: 'HR' },
];

(async () => {
  await connectMongo(config.required('MONGO_URL'), log);
  const password = config.optional('SEED_PASSWORD', 'Metro@1234');
  const passwordHash = await bcrypt.hash(password, 12);

  const byCode = {};
  for (const d of DEPARTMENTS) {
    byCode[d.code] = await Department.findOneAndUpdate({ code: d.code }, d, { upsert: true, new: true });
  }
  log.info({ count: DEPARTMENTS.length }, 'Departments ready');

  for (const u of USERS) {
    const department = u.dept ? byCode[u.dept]._id : null;
    const user = await User.findOneAndUpdate(
      { email: u.email },
      { name: u.name, email: u.email, role: u.role, department, passwordHash, isActive: true },
      { upsert: true, new: true }
    );
    if (u.role === 'manager') await Department.updateOne({ _id: department }, { headUser: user._id });
  }
  log.info({ count: USERS.length, password }, 'Demo users ready (all share this password)');

  await mongoose.disconnect();
})().catch(async (err) => {
  log.error({ err: err.message }, 'Seed failed');
  await mongoose.disconnect();
  process.exit(1);
});
