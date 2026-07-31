import express from 'express';
const router = express.Router();

router.get('/', (req, res) => {
  try {
    res.json({ messages: req.app.locals.db.getAllMessages() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', (req, res) => {
  try {
    const { db, schedulerService } = req.app.locals;
    const { phoneNumber, chatId, isGroup, message, scheduledTime } = req.body;
    
    if (!message) return res.status(400).json({ error: 'Message content is required' });
    if (!scheduledTime) return res.status(400).json({ error: 'Scheduled time is required' });
    
    const scheduledDate = new Date(scheduledTime);
    if (scheduledDate <= new Date()) return res.status(400).json({ error: 'Scheduled time must be in the future' });
    
    if (!isGroup && !phoneNumber) return res.status(400).json({ error: 'Phone number is required' });
    if (isGroup && !chatId) return res.status(400).json({ error: 'Chat ID is required for groups' });
    
    const newMessage = db.createMessage(phoneNumber || null, chatId || null, isGroup || false, message, scheduledTime);
    schedulerService.scheduleMessage(newMessage.id, scheduledTime);
    res.status(201).json({ message: newMessage });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    const { db, schedulerService } = req.app.locals;
    const message = db.getMessage(req.params.id);
    if (!message) return res.status(404).json({ error: 'Message not found' });
    if (message.status !== 'pending') return res.status(400).json({ error: 'Can only delete pending messages' });
    schedulerService.cancelScheduledMessage(req.params.id);
    db.deleteMessage(req.params.id);
    res.json({ message: 'Message deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/:id/cancel', (req, res) => {
  try {
    const { db, schedulerService } = req.app.locals;
    const message = db.getMessage(req.params.id);
    if (!message) return res.status(404).json({ error: 'Message not found' });
    if (message.status !== 'pending') return res.status(400).json({ error: 'Can only cancel pending messages' });
    schedulerService.cancelScheduledMessage(req.params.id);
    db.cancelMessage(req.params.id);
    res.json({ message: 'Message cancelled successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
