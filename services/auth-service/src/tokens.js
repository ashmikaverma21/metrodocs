const jwt = require('jsonwebtoken');

function signToken(user, { secret, expiresIn }) {
  const department = user.department ? (user.department._id || user.department).toString() : null;
  return jwt.sign(
    { sub: user._id.toString(), role: user.role, department, name: user.name },
    secret,
    { expiresIn, issuer: 'metrodocs-auth' }
  );
}

module.exports = { signToken };
