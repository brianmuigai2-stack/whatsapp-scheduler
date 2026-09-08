import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { authenticate } from '../middleware/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.join(__dirname, '../../data/uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
  }),
  limits: { fileSize: 64 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /image\/(jpeg|png|gif|webp)|video\/(mp4|3gpp)|audio\/(ogg|mpeg|mp4|aac)/;
    cb(null, allowed.test(file.mimetype));
  },
});

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const messages = await req.app.locals.db.getAllMessages(req.user.id);
    res.json({ messages: messages.filter(m => m.status_type !== 'status') });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/media/:filename', (req, res) => {
  const filePath = path.join(UPLOADS_DIR, path.basename(req.params.filename));
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Not found' });
  res.sendFile(filePath);
});

router.post('/', authenticate, upload.single('media'), async (req, res) => {
  try {
    const { db, schedulerService } = req.app.locals;
    const { phoneNumber, chatId, isGroup, recipientType, recipientName, message, scheduledTime, caption, viewOnce } = req.body;
    if (!message && !req.file) return res.status(400).json({ error: 'Message or media is required' });
    if (!scheduledTime) return res.status(400).json({ error: 'Scheduled time is required' });
    if (new Date(scheduledTime) <= new Date()) return res.status(400).json({ error: 'Scheduled time must be in the future' });
    if (!phoneNumber && !chatId) return res.status(400).json({ error: 'Choose a contact, group, channel, or phone number' });
    const mediaUrl = req.file ? req.file.path : null;
    const mediaMimeType = req.file ? req.file.mimetype : null;
    const newMessage = await db.createMessage(
      req.user.id, phoneNumber || null, chatId || null, isGroup === 'true' || isGroup === true || false,
      message || null, scheduledTime, recipientType, recipientName,
      'message', mediaUrl, mediaMimeType, caption || null
    );
    // store view_once flag in error_message field temporarily — use a dedicated column
    if (viewOnce === 'true' || viewOnce === true) {
      await db.setViewOnce(newMessage.id);
    }
    schedulerService.scheduleMessage(newMessage.id);
    res.status(201).json({ message: newMessage });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { db, schedulerService } = req.app.locals;
    const message = await db.getMessage(req.params.id, req.user.id);
    if (!message) return res.status(404).json({ error: 'Message not found' });
    if (message.status !== 'pending') return res.status(400).json({ error: 'Can only delete pending messages' });
    schedulerService.cancelScheduledMessage(req.params.id);
    await db.deleteMessage(req.params.id, req.user.id);
    res.json({ message: 'Message deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/:id/cancel', authenticate, async (req, res) => {
  try {
    const { db, schedulerService } = req.app.locals;
    const message = await db.getMessage(req.params.id, req.user.id);
    if (!message) return res.status(404).json({ error: 'Message not found' });
    if (message.status !== 'pending') return res.status(400).json({ error: 'Can only cancel pending messages' });
    schedulerService.cancelScheduledMessage(req.params.id);
    await db.cancelMessage(req.params.id, req.user.id);
    res.json({ message: 'Message cancelled successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
