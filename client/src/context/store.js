import { create } from 'zustand';

const API_URL = '/api';

export const useStore = create((set, get) => ({
  isConnected: false,
  isCheckingStatus: false,
  qrCode: null,
  connecting: false,
  phoneLoginState: 'idle',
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
      const data = await res.json();
      set({
        isConnected: data.connected,
        qrCode: data.qrCode,
        connecting: data.qrCode ? true : (data.connecting || false),
        phoneLoginState: data.phoneLoginState || 'idle',
        phoneError: null,
      });

      if (!data.connected && !data.qrCode && !data.connecting && !get().connecting && get().phoneLoginState === 'idle') {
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
      const data = await res.json();
      set({
        isConnected: data.connected,
        qrCode: data.qrCode,
        connecting: data.qrCode ? true : (data.connecting || false),
        phoneLoginState: data.phoneLoginState || 'idle',
        phoneError: null,
      });

      if (!data.connected && !data.qrCode && !data.connecting && !get().connecting && get().phoneLoginState === 'idle') {
        await get().connect();
      }

      return data;
    } catch (error) {
      set({ error: error.message });
      return null;
    }
  },

  phoneLogin: async (phoneNumber) => {
    set({ phoneLoginState: 'entering_phone', phoneError: null });
    try {
      const res = await fetch(`${API_URL}/whatsapp/phone-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Phone login failed');
      set({ phoneLoginState: data.phoneLoginState || 'waiting_for_code' });
      return data;
    } catch (error) {
      set({ phoneError: error.message, phoneLoginState: 'idle' });
      throw error;
    }
  },

  verifyPhoneCode: async (code) => {
    set({ phoneLoginState: 'verifying', phoneError: null });
    try {
      const res = await fetch(`${API_URL}/whatsapp/verify-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Verification failed');
      if (data.connected) {
        set({ isConnected: true, qrCode: null, connecting: false, phoneLoginState: 'idle' });
      }
      return data;
    } catch (error) {
      set({ phoneError: error.message, phoneLoginState: 'idle' });
      throw error;
    }
  },

  resetPhoneLogin: () => {
    set({ phoneLoginState: 'idle', phoneError: null });
  },

  connect: async () => {
    set({ connecting: true, error: null, phoneLoginState: 'idle' });
    try {
      const res = await fetch(`${API_URL}/whatsapp/connect`, { method: 'POST' });
      const data = await res.json();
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
      set({ isConnected: false, qrCode: null, contacts: [], chats: [], channels: [], phoneLoginState: 'idle', phoneError: null });
    } catch (error) {
      set({ error: error.message });
    }
  },

  fetchContacts: async () => {
    try {
      const res = await fetch(`${API_URL}/whatsapp/contacts`);
      const data = await res.json();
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
      const data = await res.json();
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
      const data = await res.json();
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
      const data = await res.json();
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
      const data = await res.json();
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
      if (!res.ok) throw new Error((await res.json()).error);
      await get().fetchMessages();
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  },

  deleteMessage: async (id) => {
    try {
      const res = await fetch(`${API_URL}/messages/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json()).error);
      await get().fetchMessages();
    } catch (error) {
      set({ error: error.message });
      throw error;
    }
  }
}));
