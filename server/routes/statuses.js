import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { authenticate } from '../middleware/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = path.join(__dirname, '../../data/uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});
const upload = multer({
  storage,
  limits: { fileSize: 64 * 1024 * 1024 }, // 64MB
  fileFilter: (req, file, cb) => {
    const allowed = /image\/(jpeg|png|gif|webp)|video\/(mp4|3gpp)|audio\/(ogg|mpeg|mp4|aac)/;
    cb(null, allowed.test(file.mimetype));
  },
});

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const messages = await req.app.locals.db.getAllMessages(req.user.id);
    res.json({ statuses: messages.filter(m => m.status_type === 'status') });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', authenticate, upload.single('media'), async (req, res) => {
  try {
    const { db, schedulerService } = req.app.locals;
    const { text, caption, scheduledTime } = req.body;

    if (!scheduledTime) return res.status(400).json({ error: 'Scheduled time is required' });
    if (new Date(scheduledTime) <= new Date()) return res.status(400).json({ error: 'Scheduled time must be in the future' });
    if (!text && !req.file) return res.status(400).json({ error: 'Provide text or a media file' });

    let mediaUrl = null;
    let mediaMimeType = null;

    if (req.file) {
      mediaUrl = req.file.path; // absolute path on disk
      mediaMimeType = req.file.mimetype;
    }

    const record = await db.createMessage(
      req.user.id, null, null, false,
      text || null, scheduledTime,
      'status', 'My Status',
      'status', mediaUrl, mediaMimeType, caption || null
    );
    schedulerService.scheduleMessage(record.id);
    res.status(201).json({ status: record });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/media/:filename', (req, res) => {
  const filePath = path.join(UPLOADS_DIR, path.basename(req.params.filename));
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Not found' });
  res.sendFile(filePath);
});

router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { db, schedulerService } = req.app.locals;
    const record = await db.getMessage(req.params.id, req.user.id);
    if (!record) return res.status(404).json({ error: 'Not found' });
    if (record.status !== 'pending') return res.status(400).json({ error: 'Can only delete pending statuses' });
    schedulerService.cancelScheduledMessage(req.params.id);
    await db.deleteMessage(req.params.id, req.user.id);
    res.json({ message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
