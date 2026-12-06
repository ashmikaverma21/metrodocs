const express = require('express');
const { z } = require('zod');
const { asyncHandler, requireRole, requireUser } = require('@metrodocs/shared');
const Department = require('../models/Department');

const createSchema = z.object({
  name: z.string().min(2).max(60),
  code: z.string().min(2).max(6),
  keywords: z.array(z.string().min(2)).default([]),
});

module.exports = function departmentRoutes() {
  const router = express.Router();

  // Any logged-in user can list departments (needed for dropdowns and the AI worker).
  router.get('/', requireUser, asyncHandler(async (req, res) => {
    const departments = await Department.find().sort({ name: 1 }).lean();
    res.json({
      departments: departments.map((d) => ({ id: d._id.toString(), name: d.name, code: d.code, keywords: d.keywords })),
    });
  }));

  router.post('/', requireRole('admin'), asyncHandler(async (req, res) => {
    const body = createSchema.parse(req.body);
    const dept = await Department.create(body);
    res.status(201).json({ department: { id: dept._id.toString(), name: dept.name, code: dept.code, keywords: dept.keywords } });
  }));

  return router;
};
