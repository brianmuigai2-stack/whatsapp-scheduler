import express from 'express';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const contacts = await req.app.locals.db.getAllContacts(req.user.id);
    res.json({ contacts });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const { db } = req.app.locals;
    const { name, phone, chatId, isGroup } = req.body;
    if (!phone && !chatId) return res.status(400).json({ error: 'Either phone or chatId is required' });
    const contact = await db.saveContact(req.user.id, { id: req.body.id, name, phone, chatId, isGroup: isGroup || false });
    res.status(201).json({ contact });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', authenticate, async (req, res) => {
  try {
    const { db } = req.app.locals;
    const contact = await db.getContact(req.params.id, req.user.id);
    if (!contact) return res.status(404).json({ error: 'Contact not found' });
    await db.deleteContact(req.params.id, req.user.id);
    res.json({ message: 'Contact deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
