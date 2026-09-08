import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const TOKEN_COOKIE_NAME = 'token';

function extractToken(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization;
  if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  if (req.query?.token && typeof req.query.token === 'string') {
    return req.query.token.trim();
  }

  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const token = cookieHeader
      .split(';')
      .map(c => c.trim())
      .find(c => c.startsWith(`${TOKEN_COOKIE_NAME}=`));
    if (token) return token.slice(TOKEN_COOKIE_NAME.length + 1).trim();
  }

  return null;
}

export function authenticate(req, res, next) {
  requiredAuthenticated(req, res, next, true);
}

export function optionalAuthenticate(req, res, next) {
  requiredAuthenticated(req, res, next, false);
}

function requiredAuthenticated(req, res, next, required) {
  const token = extractToken(req);
  if (!token) {
    if (required) {
      return res.status(401).json({ error: 'Authentication required', code: 'AUTH_REQUIRED' });
    }
    req.user = null;
    return next();
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = { id: payload.id, phone: payload.phone || null, name: payload.name || null };
  } catch (err) {
    if (required) {
      return res.status(401).json({ error: 'Invalid or expired token', code: 'INVALID_TOKEN' });
    }
    req.user = null;
  }
  next();
}
