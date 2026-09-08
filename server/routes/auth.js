import express from 'express';
import jwt from 'jsonwebtoken';
import { authenticate, optionalAuthenticate } from '../middleware/auth.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const TOKEN_COOKIE_NAME = 'token';
const JWT_EXPIRES_IN = '30d';

function isProduction() {
  return process.env.NODE_ENV === 'production';
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    phone: user.phone_number || user.phone || null,
    name: user.name || null,
  };
}

function setTokenCookie(res, token) {
  res.cookie(TOKEN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: isProduction() ? 'none' : 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearTokenCookie(res) {
  res.clearCookie(TOKEN_COOKIE_NAME, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: isProduction() ? 'none' : 'lax',
    path: '/',
  });
}

export function signToken(user) {
  return jwt.sign(
    { id: user.id, phone: user.phone_number || user.phone || null, name: user.name || null },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

export function issueAuth(res, user) {
  const token = signToken(user);
  setTokenCookie(res, token);
  return { token, user: publicUser(user) };
}

router.post('/session', optionalAuthenticate, async (req, res) => {
  try {
    const { db } = req.app.locals;
    if (req.user?.id) {
      const existing = await db.getUserById(req.user.id);
      if (existing) {
        return res.json(issueAuth(res, existing));
      }
    }
    const user = await db.createAnonymousUser();
    res.status(201).json(issueAuth(res, user));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/logout', async (req, res) => {
  clearTokenCookie(res);
  res.json({ message: 'Logged out successfully' });
});

router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await req.app.locals.db.getUserById(req.user.id);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required', code: 'AUTH_REQUIRED' });
    }
    res.json({ user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
