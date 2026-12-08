const jwt = require('jsonwebtoken');

module.exports = function authGuard(req, res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ success: false, message: 'A Bearer token is required.' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload?.id || !payload?.role) {
      return res.status(401).json({ success: false, message: 'Token payload is invalid.' });
    }
    req.user = { id: payload.id, role: payload.role };
    return next();
  } catch {
    return res.status(401).json({ success: false, message: 'Token is invalid or expired.' });
  }
};
