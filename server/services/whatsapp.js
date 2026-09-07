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
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.isShuttingDown = false;
    this.connecting = false;
    this.phoneLoginState = 'idle';

    if (!fs.existsSync(SESSION_DIR)) {
      fs.mkdirSync(SESSION_DIR, { recursive: true });
    }
  }

  async initialize() {
    if (this.client) return;

    this.connecting = true;

    const executablePath = resolveChromeExecutablePath();

    this.client = new Client({
      authStrategy: new LocalAuth({ dataPath: SESSION_DIR }),
      puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
        ...(executablePath ? { executablePath } : {}),
      },
    });

    this._registerEventHandlers();

    try {
      await this.client.initialize();
    } catch (error) {
      this.logger.error({ err: error }, 'Failed to initialize WhatsApp client');
      this._cleanupClient();
      throw error;
    }
  }

  _registerEventHandlers() {
    this.client.on('qr', (qr) => {
      this.qrCode = qr;
      this.logger.info('QR Code received');
      if (this.eventHandlers.qr) this.eventHandlers.qr(qr);
    });

    this.client.on('authenticated', () => {
      this.logger.info('WhatsApp authenticated');
      if (this.eventHandlers.authenticated) this.eventHandlers.authenticated();
    });

    this.client.on('auth_failure', (msg) => {
      this.logger.error(`WhatsApp auth failure: ${msg}`);
      this._handleAuthFailure();
      if (this.eventHandlers.auth_failure) this.eventHandlers.auth_failure(msg);
    });

    this.client.on('ready', () => {
      this.ready = true;
      this.connecting = false;
      this.qrCode = null;
      this.reconnectAttempts = 0;
      this.logger.info('WhatsApp is ready!');
      if (this.eventHandlers.ready) this.eventHandlers.ready();
    });

    this.client.on('disconnected', () => {
      this.logger.info('WhatsApp disconnected');
      this._handleDisconnection();
      if (this.eventHandlers.disconnected) this.eventHandlers.disconnected();
    });
  }

  _cleanupClient() {
    this.ready = false;
    this.qrCode = null;
    this.client = null;
    this.connecting = false;
  }

  _handleAuthFailure() {
    if (this.isShuttingDown) return;

    this._clearSessionData();
    this._cleanupClient();
    this._scheduleReconnect();
  }

  _handleDisconnection() {
    if (this.isShuttingDown) return;

    this._cleanupClient();
    this._scheduleReconnect();
  }

  _clearSessionData() {
    try {
      if (fs.existsSync(SESSION_DIR)) {
        const entries = fs.readdirSync(SESSION_DIR, { withFileTypes: true })
          .filter(d => d.isDirectory())
          .map(d => path.join(SESSION_DIR, d.name));
        for (const dir of entries) {
          fs.rmSync(dir, { recursive: true, force: true });
          this.logger.info(`Cleared stale session data: ${dir}`);
        }
      }
    } catch (error) {
      this.logger.error({ err: error }, 'Error clearing session data');
    }
  }

  _scheduleReconnect() {
    if (this.isShuttingDown) return;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.logger.error('Max reconnect attempts reached. Please restart the server.');
      return;
    }

    this.reconnectAttempts++;
    const delay = 5000 * this.reconnectAttempts;

    this.logger.info(`Reconnecting in ${delay / 1000}s (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);

    setTimeout(() => {
      if (this.isShuttingDown) return;
      this.initialize().catch(err => {
        this.logger.error('Reconnect failed:', err.message);
        this._scheduleReconnect();
      });
    }, delay);
  }

  /**
   * Starts the phone number login flow by interacting with the WhatsApp Web page.
   * Switches from QR code authentication to phone number entry.
   */
  async startPhoneLogin(phoneNumber) {
    if (!this.client || !this.client.pupPage) {
      throw new Error('WhatsApp client is not initialized');
    }

    if (this.phoneLoginState !== 'idle') {
      throw new Error('Phone login is already in progress');
    }

    this.phoneLoginState = 'entering_phone';
    const page = this.client.pupPage;
    const cleanPhone = phoneNumber.replace(/[^\d]/g, '');

    try {
      await this._clickByText([
        "can't scan", 'use your phone', 'link with phone',
        'use phone number', "don't have a phone", 'can\'t scan a qr',
        'use your phone number to link',
      ]);

      await page.waitForFunction(
        () => {
          const inputs = document.querySelectorAll('input');
          for (const input of inputs) {
            if (input.type === 'tel' || input.type === 'text' || input.type === 'number') {
              const placeholder = (input.placeholder || '').toLowerCase();
              if (placeholder.includes('phone') || placeholder.includes('number') || placeholder.includes('enter')) {
                return true;
              }
            }
          }
          return false;
        },
        { timeout: 15000 }
      );

      await page.evaluate((phone) => {
        const inputs = document.querySelectorAll('input[type="tel"], input[type="text"], input[type="number"]');
        for (const input of inputs) {
          const placeholder = (input.placeholder || '').toLowerCase();
          if (placeholder.includes('phone') || placeholder.includes('number') || placeholder.includes('enter')) {
            input.value = phone;
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            break;
          }
        }
      }, cleanPhone);

      await this._clickByText(['next', 'send', 'continue', 'verify', 'proceed']);

      await page.waitForFunction(
        () => {
          const inputs = document.querySelectorAll('input');
          for (const input of inputs) {
            if (input.type === 'number' || input.inputMode === 'numeric' || input.autocomplete === 'one-time-code') {
              return true;
            }
          }
          return false;
        },
        { timeout: 30000 }
      );

      this.phoneLoginState = 'waiting_for_code';
      this.logger.info('Phone number submitted, waiting for verification code');

      return { success: true, message: 'Verification code sent to your phone' };
    } catch (error) {
      this.logger.error({ err: error }, 'Phone login failed');
      this.phoneLoginState = 'idle';
      throw error;
    }
  }

  /**
   * Submits the verification code received on the user's phone.
   */
  async submitPhoneLoginCode(code) {
    if (!this.client || !this.client.pupPage) {
      throw new Error('WhatsApp client is not initialized');
    }

    if (this.phoneLoginState !== 'waiting_for_code') {
      throw new Error('Phone login is not waiting for a verification code');
    }

    this.phoneLoginState = 'verifying';
    const page = this.client.pupPage;

    try {
      await page.waitForSelector('input[type="number"], input[inputmode="numeric"], input[autocomplete="one-time-code"]', { timeout: 10000 });

      const codeStr = String(code);
      await page.evaluate((code) => {
        const inputs = document.querySelectorAll('input[type="number"], input[inputmode="numeric"], input[autocomplete="one-time-code"]');
        for (const input of inputs) {
          input.value = code;
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }, codeStr);

      await this._clickByText(['verify', 'confirm', 'submit', 'done', 'login', 'sign in']);

      await this._waitForReady(30000);

      this.phoneLoginState = 'idle';
      return { success: true, message: 'Login successful' };
    } catch (error) {
      this.logger.error({ err: error }, 'Phone code verification failed');
      this.phoneLoginState = 'idle';
      throw error;
    }
  }

  _waitForReady(timeout = 30000) {
    return new Promise((resolve, reject) => {
      if (this.ready) {
        resolve();
        return;
      }

      const timer = setTimeout(() => {
        if (this.client) {
          this.client.removeListener('ready', readyHandler);
        }
        reject(new Error('Timed out waiting for WhatsApp to become ready'));
      }, timeout);

      const readyHandler = () => {
        clearTimeout(timer);
        if (this.client) {
          this.client.removeListener('ready', readyHandler);
        }
        resolve();
      };

      if (this.client) {
        this.client.once('ready', readyHandler);
      } else {
        clearTimeout(timer);
        reject(new Error('WhatsApp client was destroyed while waiting'));
      }
    });
  }

  async _clickByText(matchTexts) {
    const page = this.client.pupPage;

    await page.waitForFunction(
      (texts) => {
        const elements = Array.from(document.querySelectorAll('button, a, div, span'));
        return elements.some(el => {
          const text = (el.textContent || '').toLowerCase();
          return texts.some(t => text.includes(t.toLowerCase()));
        });
      },
      { timeout: 15000 },
      matchTexts
    );

    const clicked = await page.evaluate(
      (texts) => {
        const elements = Array.from(document.querySelectorAll('button, a, div, span'));
        const target = elements.find(el => {
          const text = (el.textContent || '').toLowerCase();
          return texts.some(t => text.includes(t.toLowerCase()));
        });
        if (target) {
          target.click();
          return true;
        }
        return false;
      },
      matchTexts
    );

    if (!clicked) {
      throw new Error('Could not find phone login button on the page');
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
      this.isShuttingDown = true;
      try {
        await this.client.logout();
      } catch (error) {
        this.logger.warn({ err: error }, 'Error during logout');
      }
      this._cleanupClient();
    }
  }

  async destroy() {
    this.isShuttingDown = true;
    this.reconnectAttempts = this.maxReconnectAttempts;
    if (this.client) {
      try {
        await this.client.destroy();
      } catch (error) {
        this.logger.warn({ err: error }, 'Error during destroy');
      }
    }
    this._cleanupClient();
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
