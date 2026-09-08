import { create } from 'zustand';

const API_URL = '/api';

function getToken() {
  return localStorage.getItem('token');
}

function saveToken(token) {
  if (token) localStorage.setItem('token', token);
}

function authHeaders() {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function safeJson(res) {
  const text = await res.text();
  if (!text.trim()) {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return null;
  }
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Invalid JSON response'); }
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  if (data.token) saveToken(data.token);
  return data;
}

async function apiFetch(url, options = {}) {
  return fetch(`${API_URL}${url}`, {
    ...options,
    headers: { ...authHeaders(), ...(options.headers || {}) },
    credentials: 'include',
  });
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
  statuses: [],
  loading: false,
  error: null,

  setState: (partial) => set(partial),
  setError: (error) => set({ error }),
  clearError: () => set({ error: null }),

  _sessionPromise: null,
  ensureSession: async () => {
    if (getToken()) return;
    const state = get();
    if (state._sessionPromise) return state._sessionPromise;
    const promise = apiFetch('/auth/session', { method: 'POST' })
      .then(safeJson)
      .finally(() => set({ _sessionPromise: null }));
    set({ _sessionPromise: promise });
    return promise;
  },

  initialCheckStatus: async () => {
    set({ isCheckingStatus: true, error: null });
    try {
      await get().ensureSession();
      const res = await apiFetch('/whatsapp/status');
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
          && get().phoneLoginState === 'idle') {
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
      await get().ensureSession();
      const res = await apiFetch('/whatsapp/status');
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
      // Only auto-connect when truly idle — never when connecting, showing QR, or in phone-login flow
      if (!data.connected && !data.qrCode && !data.connecting && !get().connecting
          && get().phoneLoginState === 'idle') {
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
      const res = await apiFetch('/whatsapp/phone-login', {
        method: 'POST',
        body: JSON.stringify({ phoneNumber }),
      });
      const data = await safeJson(res);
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
      const res = await apiFetch('/whatsapp/phone-login/resend', { method: 'POST' });
      const data = await safeJson(res);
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
    try { await apiFetch('/whatsapp/phone-login/cancel', { method: 'POST' }); } catch {}
    set({ phoneLoginState: 'idle', phoneNumber: null, pairingCode: null, codeLength: 0, codeExpiresAt: null, cooldownMs: 0, phoneError: null });
  },

  resetPhoneLogin: () => set({ phoneLoginState: 'idle', phoneError: null }),

  connect: async () => {
    if (get().connecting || get().isConnected) return null;
    set({ connecting: true, error: null, phoneLoginState: 'idle' });
    try {
      const res = await apiFetch('/whatsapp/connect', { method: 'POST' });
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
      await apiFetch('/whatsapp/disconnect', { method: 'POST' });
      set({ isConnected: false, qrCode: null, contacts: [], chats: [], channels: [], phoneLoginState: 'idle', phoneNumber: null, pairingCode: null, codeLength: 0, codeExpiresAt: null, cooldownMs: 0, phoneError: null });
    } catch (error) {
      set({ error: error.message });
    }
  },

  fetchContacts: async () => {
    try {
      const res = await apiFetch('/whatsapp/contacts');
      const data = await safeJson(res);
      set({ contacts: data.contacts });
      return data.contacts;
    } catch (error) {
      set({ error: error.message });
      return [];
    }
  },

  fetchChats: async () => {
    try {
      const res = await apiFetch('/whatsapp/chats');
      const data = await safeJson(res);
      set({ chats: data.chats });
      return data.chats;
    } catch (error) {
      set({ error: error.message });
      return [];
    }
  },

  fetchChannels: async () => {
    try {
      const res = await apiFetch('/whatsapp/channels');
      const data = await safeJson(res);
      set({ channels: data.channels });
      return data.channels;
    } catch (error) {
      set({ error: error.message });
      return [];
    }
  },

  fetchMessages: async () => {
    try {
      const res = await apiFetch('/messages');
      const data = await safeJson(res);
      set({ messages: data.messages });
      return data.messages;
    } catch (error) {
      set({ error: error.message });
      return [];
    }
  },

  fetchStatuses: async () => {
    try {
      const res = await apiFetch('/statuses');
      const data = await safeJson(res);
      set({ statuses: data.statuses });
      return data.statuses;
    } catch (error) {
      set({ error: error.message });
      return [];
    }
  },

  scheduleStatus: async (formData) => {
    set({ loading: true, error: null });
    try {
      const token = localStorage.getItem('token');
      const headers = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch(`${API_URL}/statuses`, {
        method: 'POST',
        headers,
        credentials: 'include',
        body: formData,
      });
      const data = await safeJson(res);
      await get().fetchStatuses();
      return data.status;
    } catch (error) {
      set({ error: error.message });
      throw error;
    } finally {
      set({ loading: false });
    }
  },

  deleteStatus: async (id) => {
    try {
      const res = await apiFetch(`/statuses/${id}`, { method: 'DELETE' });
      await safeJson(res);
      await get().fetchStatuses();
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  scheduleMessage: async (messageData) => {
    set({ loading: true, error: null });
    try {
      let res;
      if (messageData instanceof FormData) {
        const token = localStorage.getItem('token');
        const headers = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        res = await fetch(`${API_URL}/messages`, { method: 'POST', headers, credentials: 'include', body: messageData });
      } else {
        res = await apiFetch('/messages', { method: 'POST', body: JSON.stringify(messageData) });
      }
      const data = await safeJson(res);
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
      const res = await apiFetch(`/messages/${id}/cancel`, { method: 'POST' });
      await safeJson(res);
      await get().fetchMessages();
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  deleteMessage: async (id) => {
    try {
      const res = await apiFetch(`/messages/${id}`, { method: 'DELETE' });
      await safeJson(res);
      await get().fetchMessages();
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },
}));
