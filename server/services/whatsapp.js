import pkg from 'whatsapp-web.js';
const { Client, LocalAuth, Events, MessageMedia } = pkg;
import qrcode from 'qrcode';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { serverEvents } from '../events.js';
import { exec } from 'child_process';
import { promisify } from 'util';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_DIR = path.join(__dirname, '../../.sessions');

const CHROME_CANDIDATES = [
  process.env.PUPPETEER_EXECUTABLE_PATH,
  '/snap/bin/chromium',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
];

const execAsync = promisify(exec);

async function killStaleChrome(sessionDir, logger) {
  try {
    const escapedSessionDir = sessionDir.replace(/'/g, "'\\''");
    const commands = [
      `pkill -f "user-data-dir=${escapedSessionDir}" 2>/dev/null || true`,
      `pkill -f "chromium.*${path.basename(sessionDir)}" 2>/dev/null || true`,
      `pkill -f "chrome.*${path.basename(sessionDir)}" 2>/dev/null || true`,
    ];
    for (const cmd of commands) {
      try { await execAsync(cmd); } catch {}
    }
    // Wait for processes to die
    await new Promise(r => setTimeout(r, 1000));
    // Clean lock files
    const lockFiles = ['SingletonLock', 'SingletonCookie', 'SingletonSocket'];
    const defaultDir = path.join(sessionDir, 'Default');
    for (const dir of [sessionDir, defaultDir]) {
      for (const f of lockFiles) {
        try { fs.rmSync(path.join(dir, f)); } catch {}
      }
    }
  } catch (error) {
    logger.warn({ err: error }, 'Failed to kill stale Chrome');
  }
}

function resolveChromeExecutablePath() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

export default class WhatsAppService {
  constructor(logger, userId) {
    this.logger = logger;
    this.userId = userId;
    this.client = null;
    this.qrCode = null;
    this.ready = false;
    this.eventHandlers = {};
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.isShuttingDown = false;
    this.connecting = false;
    this.phoneLoginState = 'idle';
    this.phoneNumber = null;
    this.pairingCode = null;
    this.codeExpiresAt = null;
    this.codeRequestedAt = null;
    this.resendCooldownMs = 45000;
    this.phoneLoginError = null;
    this._codeResolve = null;
    this._codeReject = null;
    this._codeTimeoutHandle = null;

    if (!fs.existsSync(SESSION_DIR)) {
      fs.mkdirSync(SESSION_DIR, { recursive: true });
    }
  }

  async initialize(options = {}) {
    if (this.client) {
      if (!options.force) return;
      try { await this.client.destroy(); } catch {}
      this._cleanupClient();
      await new Promise(r => setTimeout(r, 2000));
    }

    this.connecting = true;

    const sessionDir = path.join(SESSION_DIR, `session-${this.userId || 'default'}`);
    await killStaleChrome(sessionDir, this.logger);

    const executablePath = resolveChromeExecutablePath();

    const clientOptions = {
      authStrategy: new LocalAuth({ clientId: this.userId || 'default', dataPath: SESSION_DIR }),
      puppeteer: {
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--disable-web-security',
          '--no-first-run',
        ],
        ...(executablePath ? { executablePath } : {}),
      },
    };

    if (options.phoneNumber) {
      clientOptions.pairWithPhoneNumber = {
        phoneNumber: options.phoneNumber,
        showNotification: true,
        intervalMs: 180000,
      };
    }

    this.client = new Client(clientOptions);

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
      if (this._codeReject) {
        const reject = this._codeReject;
        this._codeResolve = null;
        this._codeReject = null;
        reject(new Error(msg || 'WhatsApp authentication failed'));
      }
    });

    this.client.on(Events.CODE_RECEIVED, (code) => {
      this.pairingCode = code;
      this.codeRequestedAt = Date.now();
      this.codeExpiresAt = this.codeRequestedAt + 180000;
      this.phoneLoginState = 'code_sent';
      this.logger.info('Pairing code received/rotated by WhatsApp');
      serverEvents.emit('whatsapp:code_sent', {
        code,
        codeLength: code.length,
        cooldownMs: this.resendCooldownMs,
        userId: this.userId,
      });
      if (this._codeResolve) {
        const resolve = this._codeResolve;
        this._codeResolve = null;
        this._codeReject = null;
        resolve(code);
      }
    });

    this.client.on('ready', () => {
      this.ready = true;
      this.connecting = false;
      this.qrCode = null;
      this.reconnectAttempts = 0;
      this.phoneLoginState = 'connected';
      this.phoneNumber = null;
      this.pairingCode = null;
      this.codeExpiresAt = null;
      this.logger.info('WhatsApp is ready!');
      if (this.eventHandlers.ready) this.eventHandlers.ready();
      serverEvents.emit('whatsapp:connected', { connected: true, userId: this.userId });
    });

    this.client.on('disconnected', () => {
      this.logger.info('WhatsApp disconnected');
      this._handleDisconnection();
      if (this.eventHandlers.disconnected) this.eventHandlers.disconnected();
      serverEvents.emit('whatsapp:disconnected', { connected: false, userId: this.userId });
    });
  }

  _cleanupClient() {
    this.ready = false;
    this.qrCode = null;
    this.client = null;
    this.connecting = false;
    if (this._codeTimeoutHandle) {
      clearTimeout(this._codeTimeoutHandle);
      this._codeTimeoutHandle = null;
    }
    if (this._codeReject) {
      const reject = this._codeReject;
      this._codeResolve = null;
      this._codeReject = null;
      reject(new Error('WhatsApp client was reset'));
    }
    this._resetPhoneLoginState();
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

  normalizePhoneNumber(phoneNumber) {
    if (typeof phoneNumber !== 'string') {
      throw new Error('Phone number must be a string');
    }
    const cleaned = phoneNumber.replace(/[^\d]/g, '');
    if (cleaned.length < 8) {
      const err = new Error('Phone number is too short');
      err.code = 'INVALID_PHONE_NUMBER';
      throw err;
    }
    if (cleaned.length > 15) {
      const err = new Error('Phone number is too long');
      err.code = 'INVALID_PHONE_NUMBER';
      throw err;
    }
    return cleaned;
  }

  _isInCoolingDown() {
    if (!this.codeRequestedAt) return false;
    const elapsed = Date.now() - this.codeRequestedAt;
    return elapsed < this.resendCooldownMs;
  }

  _resetPhoneLoginState() {
    this.phoneLoginState = 'idle';
    this.phoneNumber = null;
    this.pairingCode = null;
    this.codeExpiresAt = null;
    this.codeRequestedAt = null;
    this.phoneLoginError = null;
  }

  async _switchToPhoneLinkingMode(phoneNumber) {
    if (this.client) {
      if (this._codeResolve || this._codeReject) {
        const reject = this._codeReject;
        this._codeResolve = null;
        this._codeReject = null;
        if (this._codeTimeoutHandle) clearTimeout(this._codeTimeoutHandle);
        this._codeTimeoutHandle = null;
        reject(new Error('WhatsApp client was reset'));
      }
      try { await this.client.destroy(); } catch {}
      this._cleanupClient();
    }

    this.phoneLoginState = 'requesting_code';
    this.phoneNumber = phoneNumber;
    this.pairingCode = null;
    this.codeExpiresAt = null;
    this.codeRequestedAt = Date.now();
    this.phoneLoginError = null;

    const sessionDir = path.join(SESSION_DIR, `session-${this.userId || 'default'}`);
    await killStaleChrome(sessionDir, this.logger);

    const executablePath = resolveChromeExecutablePath();

    this.client = new Client({
      authStrategy: new LocalAuth({ clientId: this.userId || 'default', dataPath: SESSION_DIR }),
      pairWithPhoneNumber: {
        phoneNumber,
        showNotification: true,
        intervalMs: 180000,
      },
      puppeteer: {
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--disable-web-security',
          '--no-first-run',
        ],
        ...(executablePath ? { executablePath } : {}),
      },
    });

    this._registerEventHandlers();

    const codePromise = new Promise((resolve, reject) => {
      this._codeResolve = (code) => {
        if (this._codeTimeoutHandle) clearTimeout(this._codeTimeoutHandle);
        this._codeResolve = null;
        this._codeReject = null;
        resolve(code);
      };
      this._codeReject = (err) => {
        if (this._codeTimeoutHandle) clearTimeout(this._codeTimeoutHandle);
        this._codeResolve = null;
        this._codeReject = null;
        reject(err);
      };
      this._codeTimeoutHandle = setTimeout(() => {
        this._codeResolve = null;
        this._codeReject = null;
        reject(new Error('Timed out waiting for WhatsApp to generate a pairing code'));
      }, 60000);
    });

    try {
      await this.client.initialize();
    } catch (error) {
      this.logger.error({ err: error }, 'Failed to initialize WhatsApp client for phone login');
      if (this._codeReject) {
        const reject = this._codeReject;
        this._codeResolve = null;
        this._codeReject = null;
        if (this._codeTimeoutHandle) clearTimeout(this._codeTimeoutHandle);
        this._codeTimeoutHandle = null;
        reject(new Error('WhatsApp failed to initialize: ' + error.message));
      }
      this._cleanupClient();
      const err = new Error('WhatsApp failed to initialize for phone login: ' + error.message);
      err.code = 'CLIENT_NOT_INITIALIZED';
      throw err;
    }

    return codePromise;
  }

  async startPhoneLogin(phoneNumber) {
    if (this.ready || this.isConnected()) {
      const err = new Error('WhatsApp is already connected');
      err.code = 'ALREADY_CONNECTED';
      throw err;
    }

    if (this.phoneLoginState === 'requesting_code' || this.phoneLoginState === 'code_sent') {
      if (this._isInCoolingDown() || this.phoneLoginState === 'requesting_code') {
        const err = new Error('A pairing code request is already in progress');
        err.code = 'PHONE_LOGIN_IN_PROGRESS';
        throw err;
      }
    }

    let cleanPhone;
    try {
      cleanPhone = this.normalizePhoneNumber(phoneNumber);
    } catch (err) {
      this.phoneLoginError = err.message;
      throw err;
    }

    try {
      this.isShuttingDown = false;
        this.reconnectAttempts = 0;

        const codePromise = await this._switchToPhoneLinkingMode(cleanPhone);

        const code = await codePromise;
        this.pairingCode = code;
        this.phoneLoginState = 'code_sent';
        this.codeRequestedAt = Date.now();
        this.codeExpiresAt = this.codeRequestedAt + 180000;
        this.logger.info('Pairing code generated', { phone: cleanPhone });

        return {
          success: true,
          phoneNumber: cleanPhone,
          code,
          expiresAt: this.codeExpiresAt,
          cooldownMs: this.resendCooldownMs,
          codeLength: code.length,
        };
    } catch (error) {
      this.logger.error({ err: error }, 'Phone login failed');
      this.phoneLoginError = error.message;
      this.phoneLoginState = 'failed';
      this.pairingCode = null;
      this.codeExpiresAt = null;
      serverEvents.emit('whatsapp:phone_login_failed', {
        error: error.message,
        code: error.code || 'PHONE_LOGIN_FAILED',
        userId: this.userId,
      });
      throw error;
    }
  }

  async resendPairingCode() {
    if (this.ready || this.isConnected()) {
      const err = new Error('WhatsApp is already connected');
      err.code = 'ALREADY_CONNECTED';
      throw err;
    }
    if (!this.phoneNumber) {
      const err = new Error('No phone number in progress. Start the phone-login flow first.');
      err.code = 'NO_PHONE_SESSION';
      throw err;
    }
    if (this._isInCoolingDown()) {
      const waitMs = this.resendCooldownMs - (Date.now() - this.codeRequestedAt);
      const err = new Error(`Please wait ${Math.ceil(waitMs / 1000)} seconds before requesting another code`);
      err.code = 'RATE_LIMITED';
      err.cooldownMs = waitMs;
      throw err;
    }
    try {
      return await this.startPhoneLogin(this.phoneNumber);
    } catch (error) {
      serverEvents.emit('whatsapp:phone_login_failed', {
        error: error.message,
        code: error.code || 'RESEND_FAILED',
        userId: this.userId,
      });
      throw error;
    }
  }

  async cancelPhoneLogin() {
    try {
      if (this.client && typeof this.client.cancelPairingCode === 'function') {
        await this.client.cancelPairingCode();
      }
    } catch (err) {
      this.logger.warn({ err: err.message }, 'Failed to cancel pairing code');
    }
    this._resetPhoneLoginState();
  }

  getPhoneLoginStatus() {
    const cooldownRemaining = this.codeRequestedAt
      ? Math.max(0, this.resendCooldownMs - (Date.now() - this.codeRequestedAt))
      : 0;
    return {
      state: this.phoneLoginState,
      phoneNumber: this.phoneNumber,
      code: this.pairingCode,
      codeLength: this.pairingCode ? this.pairingCode.length : 0,
      expiresAt: this.codeExpiresAt,
      cooldownMs: cooldownRemaining,
      error: this.phoneLoginError,
    };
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
      { timeout: 30000 },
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

  async sendMediaMessage(to, mediaUrl, mediaMimeType, caption, viewOnce) {
    if (!this.isConnected()) throw new Error('WhatsApp is not connected');
    if (!fs.existsSync(mediaUrl)) throw new Error(`Media file not found: ${mediaUrl}`);
    const media = MessageMedia.fromFilePath(mediaUrl);
    const opts = { caption: caption || '', sendMediaAsDocument: false, isViewOnce: viewOnce || false };
    const chatId = to.includes('@') ? to : `${to}@c.us`;
    await this.client.sendMessage(chatId, media, opts);
    this.logger.info(`Media message sent to ${to}`);
    return { success: true };
  }

  async sendMediaMessageById(chatId, mediaUrl, mediaMimeType, caption, viewOnce) {
    if (!this.isConnected()) throw new Error('WhatsApp is not connected');
    if (!fs.existsSync(mediaUrl)) throw new Error(`Media file not found: ${mediaUrl}`);
    const media = MessageMedia.fromFilePath(mediaUrl);
    const opts = { caption: caption || '', sendMediaAsDocument: false, isViewOnce: viewOnce || false };
    await this.client.sendMessage(chatId, media, opts);
    this.logger.info(`Media message sent to chat ${chatId}`);
    return { success: true };
  }

  async sendStatus(statusType, content, caption) {
    if (!this.isConnected()) throw new Error('WhatsApp is not connected');

    // Patch the missing gating function once — it's safe to call repeatedly
    await this.client.pupPage.evaluate(() => {
      try {
        const g = window.require('WAWebStatusGatingUtils');
        if (typeof g.canCheckStatusRankingPosterGating !== 'function') {
          g.canCheckStatusRankingPosterGating = () => false;
        }
      } catch {}
    });

    if (statusType === 'text') {
      await this.client.pupPage.evaluate(async (text) => {
        await window.require('WAWebSendStatusMsgAction').sendStatusTextMsgAction({
          color: 0xff7acca5,
          font: 0,
          text,
        });
      }, content);
    } else {
      let media;
      if (content.startsWith('data:')) {
        const [header, data] = content.split(',');
        const mimeType = header.match(/:(.*?);/)[1];
        media = new MessageMedia(mimeType, data);
      } else if (fs.existsSync(content)) {
        media = MessageMedia.fromFilePath(content);
      } else {
        throw new Error(`Media file not found: ${content}`);
      }

      // Use the full WWebJS.sendMessage path now that the gating fn is patched
      await this.client.pupPage.evaluate(
        async (b64, mimeType, captionText, forceVoice) => {
          // getChat uses findOrCreateLatestChat — creates status@broadcast if not in collection
          const chat = await window.WWebJS.getChat('status@broadcast', { getAsModel: false });
          if (!chat) throw new Error('Status broadcast chat not found');

          const mediaObj = { data: b64, mimetype: mimeType, filename: 'status' };
          const mediaOptions = await window.WWebJS.processMediaData(mediaObj, {
            forceVoice,
            sendToStatus: true,
          });
          mediaOptions.caption = captionText || '';

          // Conn.wid is always a proper WID object — no need for asUserWidOrThrow
          const { getMaybeMePnUser, getMaybeMeLidUser } = window.require('WAWebUserPrefsMeUser');
          const meWid = getMaybeMePnUser()
            || getMaybeMeLidUser()
            || window.require('WAWebConnModel').Conn.wid;
          if (!meWid) throw new Error('Could not determine current user WID');
          const newId = await window.require('WAWebMsgKey').newId();
          const newMsgKey = new (window.require('WAWebMsgKey'))({
            from: meWid,
            to: chat.id,
            id: newId,
            participant: meWid,
            selfDir: 'out',
          });

          const mediaJson = mediaOptions.toJSON ? mediaOptions.toJSON() : {};
          delete mediaJson.id; // prevent mediaOptions from overwriting the msg key

          const message = {
            id: newMsgKey,
            ack: 0,
            body: mediaOptions.preview,
            from: meWid,
            to: chat.id,
            local: true,
            self: 'out',
            t: parseInt(Date.now() / 1000),
            isNewMsg: true,
            messageSecret: window.crypto.getRandomValues(new Uint8Array(32)),
            cannotBeRanked: true,
            author: meWid,
            ...mediaJson,
          };

          const Msg = window.require('WAWebCollections').Msg.modelClass;
          const msg = new Msg(message);

          const mediaUpdate = (data) =>
            window.require('WAWebMediaUpdateMsg')(data, mediaOptions);

          await window.require('WAWebSendStatusMsgAction')
            .sendStatusMediaMsgAction(msg, mediaUpdate);
        },
        media.data,
        media.mimetype,
        caption || '',
        statusType === 'audio',
      );
    }

    this.logger.info(`Status posted (${statusType})`);
    return { success: true };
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
