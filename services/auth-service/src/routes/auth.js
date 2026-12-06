const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { asyncHandler, HttpError, requireUser } = require('@metrodocs/shared');
const User = require('../models/User');
const { signToken } = require('../tokens');

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

module.exports = function authRoutes({ jwtSecret, jwtExpiresIn }) {
  const router = express.Router();

  // POST /auth/login -> { token, user }
  router.post('/login', asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await User.findOne({ email: email.toLowerCase() })
      .select('+passwordHash')
      .populate('department', 'name code');

    // Same message for unknown email and wrong password, so emails can't be probed.
    const ok = user && user.isActive && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) throw new HttpError(401, 'Invalid email or password');

    user.lastLoginAt = new Date();
    await user.save();

    res.json({ token: signToken(user, { secret: jwtSecret, expiresIn: jwtExpiresIn }), user: user.toPublic() });
  }));

  // GET /auth/me -> current user, fresh from the database
  router.get('/me', requireUser, asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).populate('department', 'name code');
    if (!user || !user.isActive) throw new HttpError(401, 'Account not found or disabled');
    res.json({ user: user.toPublic() });
  }));

  return router;
};
