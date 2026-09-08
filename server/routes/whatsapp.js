import express from 'express';
import WhatsAppService from '../services/whatsapp.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

function getOrCreateInstance(req) {
  const { whatsappInstances, logger } = req.app.locals;
  const userId = req.user.id;
  if (!whatsappInstances.has(userId)) {
    whatsappInstances.set(userId, new WhatsAppService(logger, userId));
  }
  return whatsappInstances.get(userId);
}

router.get('/status', authenticate, async (req, res) => {
  try {
    const svc = getOrCreateInstance(req);
    const qrCode = await svc.getQRCode();
    const phoneStatus = svc.getPhoneLoginStatus();
    res.json({
      connected: svc.isConnected(),
      qrCode,
      ready: svc.ready,
      connecting: svc.connecting,
      phoneLoginState: phoneStatus.state,
      phoneNumber: phoneStatus.phoneNumber,
      pairingCode: phoneStatus.code,
      codeLength: phoneStatus.codeLength,
      codeExpiresAt: phoneStatus.expiresAt,
      cooldownMs: phoneStatus.cooldownMs,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/connect', authenticate, async (req, res) => {
  try {
    const svc = getOrCreateInstance(req);
    if (svc.isConnected()) return res.json({ message: 'Already connected', connected: true });
    if (svc.connecting) return res.json({ message: 'Already connecting', connected: false, connecting: true });
    svc.isShuttingDown = false;
    svc.reconnectAttempts = 0;
    await svc.initialize();
    res.json({ message: 'Connection initiated', connected: false });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/phone-login', authenticate, async (req, res) => {
  try {
    const svc = getOrCreateInstance(req);
    const { phoneNumber } = req.body;
    if (!phoneNumber) return res.status(400).json({ error: 'Phone number is required', code: 'PHONE_REQUIRED' });
    if (svc.isConnected()) return res.json({ message: 'Already connected', connected: true });
    svc.isShuttingDown = false;
    svc.reconnectAttempts = 0;
    const result = await svc.startPhoneLogin(phoneNumber);
    const status = svc.getPhoneLoginStatus();
    res.json({ ...result, connected: false, phoneLoginState: status.state, codeLength: status.codeLength, cooldownMs: status.cooldownMs });
  } catch (error) {
    const statusCode = error.code === 'RATE_LIMITED' ? 429
      : error.code === 'INVALID_PHONE_NUMBER' ? 400
      : error.code === 'PHONE_LOGIN_IN_PROGRESS' ? 409 : 500;
    res.status(statusCode).json({ error: error.message, code: error.code || 'PHONE_LOGIN_FAILED', cooldownMs: error.cooldownMs || 0 });
  }
});

router.post('/phone-login/resend', authenticate, async (req, res) => {
  try {
    const svc = getOrCreateInstance(req);
    const result = await svc.resendPairingCode();
    const status = svc.getPhoneLoginStatus();
    res.json({ ...result, connected: false, phoneLoginState: status.state, codeLength: status.codeLength, cooldownMs: status.cooldownMs });
  } catch (error) {
    res.status(error.code === 'RATE_LIMITED' ? 429 : 500).json({ error: error.message, code: error.code || 'RESEND_FAILED', cooldownMs: error.cooldownMs || 0 });
  }
});

router.post('/phone-login/cancel', authenticate, async (req, res) => {
  try {
    const svc = getOrCreateInstance(req);
    await svc.cancelPhoneLogin();
    res.json({ message: 'Phone login cancelled' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/disconnect', authenticate, async (req, res) => {
  try {
    const svc = getOrCreateInstance(req);
    await svc.logout();
    res.json({ message: 'Disconnected successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/contacts', authenticate, async (req, res) => {
  try {
    const svc = getOrCreateInstance(req);
    if (!svc.isConnected()) return res.status(400).json({ error: 'WhatsApp is not connected' });
    const contacts = await svc.getContacts();
    res.json({ contacts });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/chats', authenticate, async (req, res) => {
  try {
    const svc = getOrCreateInstance(req);
    if (!svc.isConnected()) return res.status(400).json({ error: 'WhatsApp is not connected' });
    const chats = await svc.getChats();
    res.json({ chats });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/channels', authenticate, async (req, res) => {
  try {
    const svc = getOrCreateInstance(req);
    if (!svc.isConnected()) return res.status(400).json({ error: 'WhatsApp is not connected' });
    const channels = await svc.getChannels();
    res.json({ channels });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/send', authenticate, async (req, res) => {
  try {
    const svc = getOrCreateInstance(req);
    const { phone, message, chatId } = req.body;
    if (!svc.isConnected()) return res.status(400).json({ error: 'WhatsApp is not connected' });
    if (!message) return res.status(400).json({ error: 'Message is required' });
    if (chatId) await svc.sendMessageById(chatId, message);
    else if (phone) await svc.sendMessage(phone, message);
    else return res.status(400).json({ error: 'Either phone or chatId is required' });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
