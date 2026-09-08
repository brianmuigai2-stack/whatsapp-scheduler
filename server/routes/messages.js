import express from 'express';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const messages = await req.app.locals.db.getAllMessages(req.user.id);
    res.json({ messages });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const { db, schedulerService } = req.app.locals;
    const { phoneNumber, chatId, isGroup, recipientType, recipientName, message, scheduledTime } = req.body;
    if (!message) return res.status(400).json({ error: 'Message content is required' });
    if (!scheduledTime) return res.status(400).json({ error: 'Scheduled time is required' });
    if (new Date(scheduledTime) <= new Date()) return res.status(400).json({ error: 'Scheduled time must be in the future' });
    if (!phoneNumber && !chatId) return res.status(400).json({ error: 'Choose a contact, group, channel, or phone number' });
    const newMessage = await db.createMessage(req.user.id, phoneNumber || null, chatId || null, isGroup || false, message, scheduledTime, recipientType, recipientName);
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
