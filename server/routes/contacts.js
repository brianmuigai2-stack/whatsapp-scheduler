import express from 'express';
const router = express.Router();

router.get('/', (req, res) => {
  try {
    res.json({ contacts: req.app.locals.db.getAllContacts() });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', (req, res) => {
  try {
    const { db } = req.app.locals;
    const { name, phone, chatId, isGroup } = req.body;
    if (!phone && !chatId) return res.status(400).json({ error: 'Either phone or chatId is required' });
    const contact = db.saveContact({ id: req.body.id, name, phone, chatId, isGroup: isGroup || false });
    res.status(201).json({ contact });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    const { db } = req.app.locals;
    const contact = db.getContact(req.params.id);
    if (!contact) return res.status(404).json({ error: 'Contact not found' });
    db.deleteContact(req.params.id);
    res.json({ message: 'Contact deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
