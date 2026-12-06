// Who may see what. Managers only see their own department's processed documents;
// clerks, directors and admins see everything.
const { mongoose } = require('@metrodocs/shared');

const STAFF_ROLES = ['admin', 'director', 'clerk'];

function canView(user, doc) {
  if (!user) return false;
  if (STAFF_ROLES.includes(user.role)) return true;
  if (user.role === 'manager') {
    return (doc.departments || []).some((d) => (d._id || d).toString() === user.department);
  }
  return false;
}

// Mongo filter that limits a document query to what this user may see.
function documentScope(user) {
  if (STAFF_ROLES.includes(user.role)) return {};
  return { departments: new mongoose.Types.ObjectId(user.department), status: 'processed' };
}

// Mongo filter for deadlines this user may see.
function deadlineScope(user) {
  if (STAFF_ROLES.includes(user.role)) return {};
  return { department: new mongoose.Types.ObjectId(user.department) };
}

module.exports = { canView, documentScope, deadlineScope, STAFF_ROLES };
