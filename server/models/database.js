import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_PATH = path.join(__dirname, '../../data/messages.db');

export default class MessageDatabase {
  constructor() {
    const dataDir = path.join(__dirname, '../../data');
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    
    this.db = new Database(DB_PATH);
    this.init();
  }

  init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        phone_number TEXT,
        chat_id TEXT,
        is_group INTEGER DEFAULT 0,
        recipient_type TEXT DEFAULT 'contact',
        recipient_name TEXT,
        message TEXT NOT NULL,
        scheduled_time TEXT NOT NULL,
        status TEXT DEFAULT 'pending',
        error_message TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        sent_at TEXT
      );
      CREATE TABLE IF NOT EXISTS contacts (
        id TEXT PRIMARY KEY,
        name TEXT,
        phone TEXT,
        chat_id TEXT,
        is_group INTEGER DEFAULT 0,
        last_message TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status);
      CREATE INDEX IF NOT EXISTS idx_messages_scheduled ON messages(scheduled_time);
    `);

    const messageColumns = this.db.prepare('PRAGMA table_info(messages)').all().map(column => column.name);
    if (!messageColumns.includes('recipient_type')) {
      this.db.prepare("ALTER TABLE messages ADD COLUMN recipient_type TEXT DEFAULT 'contact'").run();
    }
    if (!messageColumns.includes('recipient_name')) {
      this.db.prepare('ALTER TABLE messages ADD COLUMN recipient_name TEXT').run();
    }
  }

  createMessage(phoneNumber, chatId, isGroup, message, scheduledTime, recipientType = null, recipientName = null) {
    const id = uuidv4();
    const normalizedType = recipientType || (isGroup ? 'group' : chatId ? 'chat' : 'contact');
    const stmt = this.db.prepare(`
      INSERT INTO messages (id, phone_number, chat_id, is_group, recipient_type, recipient_name, message, scheduled_time)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, phoneNumber, chatId, isGroup ? 1 : 0, normalizedType, recipientName, message, scheduledTime);
    return this.getMessage(id);
  }

  getMessage(id) {
    return this.db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
  }

  getAllMessages() {
    return this.db.prepare('SELECT * FROM messages ORDER BY created_at DESC').all();
  }

  getDueMessages() {
    const now = new Date().toISOString();
    return this.db.prepare(`
      SELECT * FROM messages 
      WHERE status = 'pending' AND scheduled_time <= ?
      ORDER BY scheduled_time ASC
    `).all(now);
  }

  markMessageAsSent(id) {
    this.db.prepare(`UPDATE messages SET status = 'sent', sent_at = CURRENT_TIMESTAMP WHERE id = ?`).run(id);
  }

  markMessageAsFailed(id, errorMessage) {
    this.db.prepare(`UPDATE messages SET status = 'failed', error_message = ? WHERE id = ?`).run(errorMessage, id);
  }

  deleteMessage(id) {
    this.db.prepare('DELETE FROM messages WHERE id = ?').run(id);
  }

  cancelMessage(id) {
    this.db.prepare(`UPDATE messages SET status = 'cancelled' WHERE id = ? AND status = 'pending'`).run(id);
  }

  saveContact(contact) {
    const id = contact.id || uuidv4();
    this.db.prepare(`
      INSERT OR REPLACE INTO contacts (id, name, phone, chat_id, is_group, last_message, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).run(id, contact.name, contact.phone, contact.chatId, contact.isGroup ? 1 : 0, contact.lastMessage);
    return this.getContact(id);
  }

  getContact(id) {
    return this.db.prepare('SELECT * FROM contacts WHERE id = ?').get(id);
  }

  getAllContacts() {
    return this.db.prepare('SELECT * FROM contacts ORDER BY updated_at DESC').all()
      .map(c => ({ ...c, isGroup: c.is_group === 1 }));
  }

  close() {
    this.db.close();
  }
}
