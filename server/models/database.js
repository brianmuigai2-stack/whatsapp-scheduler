import pg from 'pg';
import { v4 as uuidv4 } from 'uuid';

const { Pool } = pg;

let _pool = null;
let _initDone = false;

function getPool() {
  if (_pool) return _pool;
  _pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
  });
  _pool.on('error', () => { _pool = null; _initDone = false; });
  return _pool;
}

async function qRaw(text, params) {
  return getPool().query(text, params);
}

async function ensureInit() {
  if (_initDone) return;
  let lastErr;
  for (let i = 0; i < 5; i++) {
    try {
      if (i > 0) { _pool = null; await new Promise(r => setTimeout(r, 2000 * i)); }
      await qRaw(`CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, name TEXT, phone_number TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )`);
      await qRaw(`ALTER TABLE users ALTER COLUMN email DROP NOT NULL`).catch(() => {});
      await qRaw(`ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL`).catch(() => {});
      await qRaw(`CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        phone_number TEXT, chat_id TEXT,
        is_group BOOLEAN DEFAULT FALSE,
        recipient_type TEXT DEFAULT 'contact',
        recipient_name TEXT,
        message TEXT,
        scheduled_time TIMESTAMPTZ NOT NULL,
        status TEXT DEFAULT 'pending',
        error_message TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        sent_at TIMESTAMPTZ,
        status_type TEXT DEFAULT 'message',
        media_url TEXT,
        media_mime_type TEXT,
        caption TEXT
      )`);
      await qRaw(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS status_type TEXT DEFAULT 'message'`).catch(() => {});
      await qRaw(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS media_url TEXT`).catch(() => {});
      await qRaw(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS media_mime_type TEXT`).catch(() => {});
      await qRaw(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS caption TEXT`).catch(() => {});
      await qRaw(`ALTER TABLE messages ALTER COLUMN message DROP NOT NULL`).catch(() => {});
      await qRaw(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS view_once BOOLEAN DEFAULT FALSE`).catch(() => {});
      await qRaw(`CREATE TABLE IF NOT EXISTS contacts (
        id TEXT PRIMARY KEY,
        user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        name TEXT, phone TEXT, chat_id TEXT,
        is_group BOOLEAN DEFAULT FALSE,
        last_message TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )`);
      await qRaw(`CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status)`);
      await qRaw(`CREATE INDEX IF NOT EXISTS idx_messages_scheduled ON messages(scheduled_time)`);
      await qRaw(`CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id)`);
      await qRaw(`CREATE INDEX IF NOT EXISTS idx_contacts_user ON contacts(user_id)`);
      _initDone = true;
      return;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

async function q(text, params) {
  await ensureInit();
  return getPool().query(text, params);
}

export default class MessageDatabase {
  async init() { await ensureInit(); }

  async createAnonymousUser() {
    const id = uuidv4();
    const { rows } = await q('INSERT INTO users (id) VALUES ($1) RETURNING *', [id]);
    return rows[0];
  }

  async getUserById(id) {
    const { rows } = await q('SELECT * FROM users WHERE id = $1', [id]);
    return rows[0] || null;
  }

  async createMessage(userId, phoneNumber, chatId, isGroup, message, scheduledTime, recipientType = null, recipientName = null, statusType = 'message', mediaUrl = null, mediaMimeType = null, caption = null) {
    const id = uuidv4();
    const type = recipientType || (isGroup ? 'group' : chatId ? 'chat' : 'contact');
    const { rows } = await q(
      `INSERT INTO messages (id, user_id, phone_number, chat_id, is_group, recipient_type, recipient_name, message, scheduled_time, status_type, media_url, media_mime_type, caption)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [id, userId, phoneNumber, chatId, isGroup, type, recipientName, message, scheduledTime, statusType, mediaUrl, mediaMimeType, caption]
    );
    return rows[0];
  }

  async setViewOnce(id) {
    await q(`UPDATE messages SET view_once = TRUE WHERE id = $1`, [id]);
  }

  async getMessage(id, userId) {
    const { rows } = await q('SELECT * FROM messages WHERE id = $1 AND user_id = $2', [id, userId]);
    return rows[0] || null;
  }

  async getAllMessages(userId) {
    const { rows } = await q('SELECT * FROM messages WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
    return rows;
  }

  async getDueMessages() {
    const { rows } = await q(`SELECT * FROM messages WHERE status = 'pending' AND scheduled_time <= NOW() ORDER BY scheduled_time ASC`);
    return rows;
  }

  async markMessageAsSent(id) {
    await q(`UPDATE messages SET status = 'sent', sent_at = NOW() WHERE id = $1`, [id]);
  }

  async markMessageAsFailed(id, errorMessage) {
    await q(`UPDATE messages SET status = 'failed', error_message = $1 WHERE id = $2`, [errorMessage, id]);
  }

  async deleteMessage(id, userId) {
    await q('DELETE FROM messages WHERE id = $1 AND user_id = $2', [id, userId]);
  }

  async cancelMessage(id, userId) {
    await q(`UPDATE messages SET status = 'cancelled' WHERE id = $1 AND user_id = $2 AND status = 'pending'`, [id, userId]);
  }

  async saveContact(userId, contact) {
    const id = contact.id || uuidv4();
    const { rows } = await q(
      `INSERT INTO contacts (id, user_id, name, phone, chat_id, is_group, last_message, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW())
       ON CONFLICT (id) DO UPDATE SET name=$3, phone=$4, chat_id=$5, is_group=$6, last_message=$7, updated_at=NOW()
       RETURNING *`,
      [id, userId, contact.name, contact.phone, contact.chatId, contact.isGroup || false, contact.lastMessage]
    );
    return rows[0];
  }

  async getContact(id, userId) {
    const { rows } = await q('SELECT * FROM contacts WHERE id = $1 AND user_id = $2', [id, userId]);
    return rows[0] || null;
  }

  async getAllContacts(userId) {
    const { rows } = await q('SELECT * FROM contacts WHERE user_id = $1 ORDER BY updated_at DESC', [userId]);
    return rows;
  }

  async deleteContact(id, userId) {
    await q('DELETE FROM contacts WHERE id = $1 AND user_id = $2', [id, userId]);
  }
}
