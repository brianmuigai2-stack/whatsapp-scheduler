import { create } from 'zustand';

const API_URL = '/api';

async function safeJson(res) {
  if (!res.ok) {
    const text = await res.text();
    let error = `HTTP ${res.status}`;
    try {
      const data = JSON.parse(text);
      error = data.error || error;
    } catch {
      // ignore JSON parse error for error response
    }
    throw new Error(error);
  }
  const text = await res.text();
  if (!text.trim()) {
    throw new Error('Server returned empty response');
  }
  return JSON.parse(text);
}

export const useStore = create((set, get) => ({
  isConnected: false,
  isCheckingStatus: false,
  qrCode: null,
  connecting: false,
  phoneLoginState: 'idle',
  phoneNumber: null,
  pairingCode: null,
  codeLength: 0,
  codeExpiresAt: null,
  cooldownMs: 0,
  phoneError: null,
  contacts: [],
  chats: [],
  channels: [],
  messages: [],
  loading: false,
  error: null,

  setError: (error) => set({ error }),
  clearError: () => set({ error: null }),

  initialCheckStatus: async () => {
    set({ isCheckingStatus: true, error: null });
    try {
      const res = await fetch(`${API_URL}/whatsapp/status`);
      const data = await safeJson(res);
      set({
        isConnected: data.connected,
        qrCode: data.qrCode,
        connecting: data.qrCode ? true : (data.connecting || false),
        phoneLoginState: data.phoneLoginState || 'idle',
        phoneNumber: data.phoneNumber || null,
        pairingCode: data.pairingCode || null,
        codeLength: data.codeLength || 0,
        codeExpiresAt: data.codeExpiresAt || null,
        cooldownMs: data.cooldownMs || 0,
        phoneError: null,
      });

      if (!data.connected && !data.qrCode && !data.connecting && !get().connecting
          && ['idle', 'connected', 'failed'].includes(get().phoneLoginState || 'idle')) {
        await get().connect();
      }

      return data;
    } catch (error) {
      set({ error: error.message });
      return null;
    } finally {
      set({ isCheckingStatus: false });
    }
  },

  checkStatus: async () => {
    try {
      const res = await fetch(`${API_URL}/whatsapp/status`);
      const data = await safeJson(res);
      set({
        isConnected: data.connected,
        qrCode: data.qrCode,
        connecting: data.qrCode ? true : (data.connecting || false),
        phoneLoginState: data.phoneLoginState || 'idle',
        phoneNumber: data.phoneNumber || null,
        pairingCode: data.pairingCode || null,
        codeLength: data.codeLength || 0,
        codeExpiresAt: data.codeExpiresAt || null,
        cooldownMs: data.cooldownMs || 0,
        phoneError: null,
      });

      if (!data.connected && !data.qrCode && !data.connecting && !get().connecting
          && ['idle', 'connected', 'failed'].includes(get().phoneLoginState || 'idle')) {
        await get().connect();
      }

      return data;
    } catch (error) {
      set({ error: error.message });
      return null;
    }
  },

  phoneLogin: async (phoneNumber) => {
    set({ phoneLoginState: 'requesting_code', phoneError: null });
    try {
      const res = await fetch(`${API_URL}/whatsapp/phone-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber }),
      });
      const data = await safeJson(res);
      if (!res.ok) {
        const err = new Error(data.error || 'Phone login failed');
        err.code = data.code;
        throw err;
      }
      set({
        phoneLoginState: data.phoneLoginState || 'code_sent',
        phoneNumber: data.phoneNumber || phoneNumber,
        pairingCode: data.code || null,
        codeLength: data.codeLength || 0,
        codeExpiresAt: data.expiresAt || null,
        cooldownMs: data.cooldownMs || 0,
      });
      return data;
    } catch (error) {
      set({ phoneError: error.message, phoneLoginState: 'failed' });
      throw error;
    }
  },

  resendPhoneCode: async () => {
    set({ phoneError: null });
    try {
      const res = await fetch(`${API_URL}/whatsapp/phone-login/resend`, { method: 'POST' });
      const data = await safeJson(res);
      if (!res.ok) {
        const err = new Error(data.error || 'Could not resend code');
        err.code = data.code;
        err.cooldownMs = data.cooldownMs || 0;
        throw err;
      }
      set({
        phoneLoginState: data.phoneLoginState || 'code_sent',
        pairingCode: data.code || null,
        codeLength: data.codeLength || 0,
        codeExpiresAt: data.expiresAt || null,
        cooldownMs: data.cooldownMs || 0,
      });
      return data;
    } catch (error) {
      set({ phoneError: error.message });
      throw error;
    }
  },

  changeNumber: async () => {
    try {
      await fetch(`${API_URL}/whatsapp/phone-login/cancel`, { method: 'POST' });
    } catch {}
    set({
      phoneLoginState: 'idle',
      phoneNumber: null,
      pairingCode: null,
      codeLength: 0,
      codeExpiresAt: null,
      cooldownMs: 0,
      phoneError: null,
    });
  },

  resetPhoneLogin: () => {
    set({ phoneLoginState: 'idle', phoneError: null });
  },

  connect: async () => {
    set({ connecting: true, error: null, phoneLoginState: 'idle' });
    try {
      const res = await fetch(`${API_URL}/whatsapp/connect`, { method: 'POST' });
      const data = await safeJson(res);
      if (data.connected) set({ isConnected: true, qrCode: null, connecting: false });
      return data;
    } catch (error) {
      set({ error: error.message, connecting: false });
      return null;
    }
  },

  disconnect: async () => {
    try {
      await fetch(`${API_URL}/whatsapp/disconnect`, { method: 'POST' });
      set({
        isConnected: false,
        qrCode: null,
        contacts: [],
        chats: [],
        channels: [],
        phoneLoginState: 'idle',
        phoneNumber: null,
        pairingCode: null,
        codeLength: 0,
        codeExpiresAt: null,
        cooldownMs: 0,
        phoneError: null,
      });
    } catch (error) {
      set({ error: error.message });
    }
  },

  fetchContacts: async () => {
    try {
      const res = await fetch(`${API_URL}/whatsapp/contacts`);
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to fetch contacts');
      set({ contacts: data.contacts });
      return data.contacts;
    } catch (error) {
      set({ error: error.message });
      return [];
    }
  },

  fetchChats: async () => {
    try {
      const res = await fetch(`${API_URL}/whatsapp/chats`);
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to fetch chats');
      set({ chats: data.chats });
      return data.chats;
    } catch (error) {
      set({ error: error.message });
      return [];
    }
  },

  fetchChannels: async () => {
    try {
      const res = await fetch(`${API_URL}/whatsapp/channels`);
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to fetch channels');
      set({ channels: data.channels });
      return data.channels;
    } catch (error) {
      set({ error: error.message });
      return [];
    }
  },

  fetchMessages: async () => {
    try {
      const res = await fetch(`${API_URL}/messages`);
      const data = await safeJson(res);
      set({ messages: data.messages });
      return data.messages;
    } catch (error) {
      set({ error: error.message });
      return [];
    }
  },

  scheduleMessage: async (messageData) => {
    set({ loading: true, error: null });
    try {
      const res = await fetch(`${API_URL}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(messageData)
      });
      const data = await safeJson(res);
      if (!res.ok) throw new Error(data.error || 'Failed to schedule message');
      await get().fetchMessages();
      return data.message;
    } catch (error) {
      set({ error: error.message });
      throw error;
    } finally {
      set({ loading: false });
    }
  },

  cancelMessage: async (id) => {
    try {
      const res = await fetch(`${API_URL}/messages/${id}/cancel`, { method: 'POST' });
      await safeJson(res);
      await get().fetchMessages();
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  deleteMessage: async (id) => {
    try {
      const res = await fetch(`${API_URL}/messages/${id}`, { method: 'DELETE' });
      await safeJson(res);
      await get().fetchMessages();
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  }
}));
