// Who may see which document. Managers only see their own department's documents;
// clerks, directors and admins see everything.
function canView(user, doc) {
  if (!user) return false;
  if (['admin', 'director', 'clerk'].includes(user.role)) return true;
  if (user.role === 'manager') {
    return (doc.departments || []).some((d) => (d._id || d).toString() === user.department);
  }
  return false;
}

module.exports = { canView };
