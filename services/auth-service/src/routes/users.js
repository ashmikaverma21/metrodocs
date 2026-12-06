const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { asyncHandler, HttpError, requireRole, ROLES } = require('@metrodocs/shared');
const User = require('../models/User');
const Department = require('../models/Department');

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Must be a valid id');

const createSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(8, 'At least 8 characters'),
  role: z.enum(ROLES),
  department: objectId.nullable().optional(),
  preferredLang: z.enum(['en', 'ml']).optional(),
});

const updateSchema = z.object({
  name: z.string().min(2).max(80).optional(),
  role: z.enum(ROLES).optional(),
  department: objectId.nullable().optional(),
  preferredLang: z.enum(['en', 'ml']).optional(),
  isActive: z.boolean().optional(),
});

// Managers and clerks belong to a department; directors and admins see everything.
async function checkDepartment(role, department) {
  const needsDept = role === 'manager' || role === 'clerk';
  if (needsDept && !department) throw new HttpError(400, `A ${role} must belong to a department`);
  if (!needsDept) return null;
  const exists = await Department.exists({ _id: department });
  if (!exists) throw new HttpError(400, 'Department not found');
  return department;
}

module.exports = function userRoutes() {
  const router = express.Router();

  // GET /users/team: people a deadline can be assigned to. Managers get their own
  // department; admins pass ?department=<id>. Declared before the admin-only guard.
  router.get('/team', requireRole('manager', 'admin'), asyncHandler(async (req, res) => {
    const department = req.user.role === 'manager' ? req.user.department : req.query.department;
    if (!department) throw new HttpError(400, 'Pass ?department=<id>');
    objectId.parse(department);
    const users = await User.find({ department, isActive: true }).select('name email role department').sort({ name: 1 }).lean();
    res.json({ users: users.map((u) => ({ id: u._id.toString(), name: u.name, email: u.email, role: u.role })) });
  }));

  router.use(requireRole('admin'));

  router.get('/', asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.role) filter.role = req.query.role;
    if (req.query.department) filter.department = req.query.department;
    const users = await User.find(filter).populate('department', 'name code').sort({ name: 1 });
    res.json({ users: users.map((u) => u.toPublic()) });
  }));

  router.post('/', asyncHandler(async (req, res) => {
    const body = createSchema.parse(req.body);
    const department = await checkDepartment(body.role, body.department);
    const user = await User.create({
      name: body.name,
      email: body.email,
      passwordHash: await bcrypt.hash(body.password, 12),
      role: body.role,
      department,
      preferredLang: body.preferredLang,
    });
    await user.populate('department', 'name code');
    res.status(201).json({ user: user.toPublic() });
  }));

  router.patch('/:id', asyncHandler(async (req, res) => {
    objectId.parse(req.params.id);
    const body = updateSchema.parse(req.body);
    const user = await User.findById(req.params.id);
    if (!user) throw new HttpError(404, 'User not found');
    if (req.params.id === req.user.id && body.isActive === false) {
      throw new HttpError(400, 'You cannot disable your own account');
    }

    const role = body.role ?? user.role;
    const deptInput = body.department !== undefined ? body.department : user.department?.toString();
    user.department = await checkDepartment(role, deptInput);
    Object.assign(user, { ...body, department: user.department });
    await user.save();
    await user.populate('department', 'name code');
    res.json({ user: user.toPublic() });
  }));

  return router;
};
