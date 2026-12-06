// The gateway is the only JWT reader: identity headers must come from the token only.
const jwt = require('jsonwebtoken');
const { makeAuth } = require('../../services/gateway/src/auth');

const { requireAuth, authenticateUpgrade } = makeAuth({ jwtSecret: 'test-secret', gatewaySecret: 'gw' });
const token = (claims, secret = 'test-secret') => jwt.sign(claims, secret, { issuer: 'metrodocs-auth' });
const res = () => { const r = { status: jest.fn(() => r), json: jest.fn(() => r) }; return r; };

test('a valid token sets trusted headers and replaces spoofed ones', () => {
  const req = { headers: { authorization: `Bearer ${token({ sub: 'u1', role: 'manager', department: 'D1', name: 'R. Nair' })}`, 'x-user-role': 'admin' } };
  const next = jest.fn();
  requireAuth(req, res(), next);
  expect(next).toHaveBeenCalled();
  expect(req.headers['x-user-role']).toBe('manager');
  expect(req.headers['x-user-department']).toBe('D1');
  expect(req.headers['x-gateway-secret']).toBe('gw');
});

test('no token or a forged token is rejected with 401', () => {
  for (const authorization of [undefined, `Bearer ${token({ sub: 'u1', role: 'admin' }, 'wrong')}`]) {
    const r = res();
    const next = jest.fn();
    requireAuth({ headers: { authorization, 'x-user-role': 'admin' } }, r, next);
    expect(next).not.toHaveBeenCalled();
    expect(r.status).toHaveBeenCalledWith(401);
  }
});

test('websocket upgrade reads ?token= and removes it from the URL', () => {
  const req = { url: `/socket.io/?EIO=4&transport=websocket&token=${token({ sub: 'u2', role: 'clerk' })}`, headers: {} };
  expect(authenticateUpgrade(req)).toBeNull();
  expect(req.url).not.toContain('token=');
  expect(req.headers['x-user-id']).toBe('u2');
});
