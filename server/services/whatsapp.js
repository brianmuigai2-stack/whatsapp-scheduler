import pkg from 'whatsapp-web.js';
const { Client, LocalAuth } = pkg;
import qrcode from 'qrcode';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_DIR = path.join(__dirname, '../../.sessions');

const CHROME_CANDIDATES = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
];

function resolveChromeExecutablePath() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

export default class WhatsAppService {
  constructor(logger) {
    this.logger = logger;
    this.client = null;
    this.qrCode = null;
    this.ready = false;
    this.eventHandlers = {};
    
    if (!fs.existsSync(SESSION_DIR)) {
      fs.mkdirSync(SESSION_DIR, { recursive: true });
    }
  }

  async initialize() {
    if (this.client) return;

    const executablePath = resolveChromeExecutablePath();

    this.client = new Client({
      authStrategy: new LocalAuth({ dataPath: SESSION_DIR }),
      puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
        ...(executablePath ? { executablePath } : {}),
      },
    });

    this.client.on('qr', (qr) => {
      this.qrCode = qr;
      this.logger.info('QR Code received');
      if (this.eventHandlers.qr) this.eventHandlers.qr(qr);
    });

    this.client.on('ready', () => {
      this.ready = true;
      this.qrCode = null;
      this.logger.info('WhatsApp is ready!');
      if (this.eventHandlers.ready) this.eventHandlers.ready();
    });

    this.client.on('disconnected', () => {
      this.ready = false;
      this.client = null;
      this.logger.info('WhatsApp disconnected');
      if (this.eventHandlers.disconnected) this.eventHandlers.disconnected();
    });

    try {
      await this.client.initialize();
    } catch (error) {
      this.client = null;
      this.ready = false;
      this.qrCode = null;
      throw error;
    }
  }

  on(event, handler) {
    this.eventHandlers[event] = handler;
  }

  async getQRCode() {
    if (this.qrCode) return await qrcode.toDataURL(this.qrCode);
    return null;
  }

  isConnected() {
    return this.ready && this.client !== null;
  }

  async getContacts() {
    if (!this.isConnected()) throw new Error('WhatsApp is not connected');
    const contacts = await this.client.getContacts();
    const seen = new Set();
    return contacts
      .filter(c => !c.isMe && c.isMyContact)
      .map(c => this.mapContact(c))
      .filter(c => c.name || c.number || c.type !== 'contact')
      .filter(c => {
        if (seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      });
  }

  getChatType(chat) {
    const serializedId = chat.id?._serialized || '';
    if (chat.isChannel || chat.id?.server === 'newsletter' || serializedId.includes('@newsletter')) return 'channel';
    if (chat.isGroup || chat.id?.server === 'g.us' || serializedId.includes('@g.us')) return 'group';
    return 'contact';
  }

  mapContact(contact) {
    const type = this.getChatType(contact);
    return {
      id: contact.id._serialized,
      name: contact.name || contact.pushname || contact.shortName || contact.verifiedName || contact.number || 'Unknown',
      number: type === 'contact' ? contact.number : null,
      isGroup: type === 'group',
      isChannel: type === 'channel',
      type
    };
  }

  mapChat(chat) {
    const type = this.getChatType(chat);
    return {
      id: chat.id._serialized,
      name: chat.name || 'Unnamed chat',
      unreadCount: chat.unreadCount || 0,
      isGroup: type === 'group',
      isChannel: type === 'channel',
      isReadOnly: Boolean(chat.isReadOnly),
      type,
      description: chat.description || chat.channelMetadata?.description || null,
      lastMessage: chat.lastMessage?.body || null
    };
  }

  async getChats() {
    if (!this.isConnected()) throw new Error('WhatsApp is not connected');
    const chats = await this.client.getChats();
    return chats
      .filter(c => c.unreadCount > 0 || c.name)
      .map(c => this.mapChat(c));
  }

  async getChannels() {
    if (!this.isConnected()) throw new Error('WhatsApp is not connected');
    const channels = typeof this.client.getChannels === 'function'
      ? await this.client.getChannels()
      : (await this.client.getChats()).filter(c => this.getChatType(c) === 'channel');
    return channels.map(c => this.mapChat(c));
  }

  async sendMessage(to, message) {
    if (!this.isConnected()) throw new Error('WhatsApp is not connected');
    const formattedNumber = to.includes('@') ? to : `${to}@c.us`;
    await this.client.sendMessage(formattedNumber, message);
    this.logger.info(`Message sent to ${to}`);
    return { success: true, to };
  }

  async sendMessageById(chatId, message) {
    if (!this.isConnected()) throw new Error('WhatsApp is not connected');
    await this.client.sendMessage(chatId, message);
    this.logger.info(`Message sent to chat ${chatId}`);
    return { success: true, chatId };
  }

  async logout() {
    if (this.client) {
      await this.client.logout();
      this.client = null;
      this.ready = false;
      this.qrCode = null;
    }
  }

  async destroy() {
    if (this.client) await this.client.destroy();
    this.client = null;
    this.ready = false;
  }

  cleanupOldSessions() {
    try {
      if (fs.existsSync(SESSION_DIR)) {
        const files = fs.readdirSync(SESSION_DIR);
        const thirtyDaysAgo = new Date() - (30 * 24 * 60 * 60 * 1000);
        files.forEach(file => {
          const filePath = path.join(SESSION_DIR, file);
          const stats = fs.statSync(filePath);
          if (stats.mtime.getTime() < thirtyDaysAgo) {
            fs.rmSync(filePath, { recursive: true, force: true });
            this.logger.info(`Cleaned up old session: ${file}`);
          }
        });
      }
    } catch (error) {
      this.logger.error({ err: error }, 'Error cleaning up sessions');
    }
  }
}
