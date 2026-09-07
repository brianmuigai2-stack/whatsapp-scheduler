import express from 'express';
const router = express.Router();

router.get('/status', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    const qrCode = await whatsappService.getQRCode();
    const phoneStatus = whatsappService.getPhoneLoginStatus();
    res.json({
      connected: whatsappService.isConnected(),
      qrCode,
      ready: whatsappService.ready,
      connecting: whatsappService.connecting,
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

router.post('/connect', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    if (whatsappService.isConnected()) {
      return res.json({ message: 'Already connected', connected: true });
    }
    whatsappService.isShuttingDown = false;
    whatsappService.reconnectAttempts = 0;
    await whatsappService.initialize();
    res.json({ message: 'Connection initiated', connected: false });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/phone-login', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    const { phoneNumber } = req.body;
    if (!phoneNumber) {
      return res.status(400).json({ error: 'Phone number is required', code: 'PHONE_REQUIRED' });
    }
    if (whatsappService.isConnected()) {
      return res.json({ message: 'Already connected', connected: true });
    }
    whatsappService.isShuttingDown = false;
    whatsappService.reconnectAttempts = 0;

    const result = await whatsappService.startPhoneLogin(phoneNumber);
    const status = whatsappService.getPhoneLoginStatus();
    res.json({
      ...result,
      connected: false,
      phoneLoginState: status.state,
      codeLength: status.codeLength,
      cooldownMs: status.cooldownMs,
    });
  } catch (error) {
    const status = (error && error.code === 'RATE_LIMITED')
      ? 429
      : (error && error.code === 'INVALID_PHONE_NUMBER')
        ? 400
        : (error && error.code === 'PHONE_LOGIN_IN_PROGRESS')
          ? 409
          : 500;
    res.status(status).json({
      error: error.message,
      code: error.code || 'PHONE_LOGIN_FAILED',
      cooldownMs: error.cooldownMs || 0,
    });
  }
});

router.post('/phone-login/resend', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    const result = await whatsappService.resendPairingCode();
    const status = whatsappService.getPhoneLoginStatus();
    res.json({
      ...result,
      connected: false,
      phoneLoginState: status.state,
      codeLength: status.codeLength,
      cooldownMs: status.cooldownMs,
    });
  } catch (error) {
    const status = (error && error.code === 'RATE_LIMITED')
      ? 429
      : 500;
    res.status(status).json({
      error: error.message,
      code: error.code || 'RESEND_FAILED',
      cooldownMs: error.cooldownMs || 0,
    });
  }
});

router.post('/phone-login/cancel', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    await whatsappService.cancelPhoneLogin();
    res.json({ message: 'Phone login cancelled' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/disconnect', async (req, res) => {
  try {
    await req.app.locals.whatsappService.logout();
    res.json({ message: 'Disconnected successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/contacts', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    if (!whatsappService.isConnected()) return res.status(400).json({ error: 'WhatsApp is not connected' });
    const contacts = await whatsappService.getContacts();
    res.json({ contacts });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/chats', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    if (!whatsappService.isConnected()) return res.status(400).json({ error: 'WhatsApp is not connected' });
    const chats = await whatsappService.getChats();
    res.json({ chats });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/channels', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    if (!whatsappService.isConnected()) return res.status(400).json({ error: 'WhatsApp is not connected' });
    const channels = await whatsappService.getChannels();
    res.json({ channels });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/send', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    const { phone, message, chatId } = req.body;
    if (!whatsappService.isConnected()) return res.status(400).json({ error: 'WhatsApp is not connected' });
    if (!message) return res.status(400).json({ error: 'Message is required' });
    if (chatId) await whatsappService.sendMessageById(chatId, message);
    else if (phone) await whatsappService.sendMessage(phone, message);
    else return res.status(400).json({ error: 'Either phone or chatId is required' });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
