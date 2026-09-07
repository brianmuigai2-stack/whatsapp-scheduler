import express from 'express';
const router = express.Router();

router.get('/status', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    const qrCode = await whatsappService.getQRCode();
    res.json({ connected: whatsappService.isConnected(), qrCode, ready: whatsappService.ready, connecting: whatsappService.connecting, phoneLoginState: whatsappService.phoneLoginState });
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
      return res.status(400).json({ error: 'Phone number is required' });
    }
    if (whatsappService.isConnected()) {
      return res.json({ message: 'Already connected', connected: true });
    }
    whatsappService.isShuttingDown = false;
    whatsappService.reconnectAttempts = 0;
    if (!whatsappService.client) {
      await whatsappService.initialize();
    }
    const result = await whatsappService.startPhoneLogin(phoneNumber);
    res.json({ ...result, connected: false, phoneLoginState: whatsappService.phoneLoginState });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/verify-code', async (req, res) => {
  try {
    const { whatsappService } = req.app.locals;
    const { code } = req.body;
    if (!code) {
      return res.status(400).json({ error: 'Verification code is required' });
    }
    const result = await whatsappService.submitPhoneLoginCode(code);
    res.json({ ...result, connected: whatsappService.isConnected() });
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
