const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getApiBase() {
  return API_BASE.replace(/\/$/, '');
}

function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('token');
}

export function saveToken(token) {
  if (token) localStorage.setItem('token', token);
}

function getAuthHeaders() {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function handleResponse(res) {
  if (res.status === 401) {
    localStorage.removeItem('token');
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Unauthorized');
  }
  const text = await res.text();
  if (!text.trim()) return null;
  try {
    const data = JSON.parse(text);
    if (!res.ok) throw new Error(data.error || data.message || `HTTP ${res.status}`);
    if (data.token) saveToken(data.token);
    return data;
  } catch (err) {
    if (!res.ok) throw err;
    return null;
  }
}

export async function postFormData(url, formData) {
  const token = getToken();
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${getApiBase()}${url}`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: formData,
  });
  return handleResponse(res);
}

export async function get(url) {
  const res = await fetch(`${getApiBase()}${url}`, {
    method: 'GET',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return handleResponse(res);
}

export async function post(url, body) {
  const res = await fetch(`${getApiBase()}${url}`, {
    method: 'POST',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(body ?? {}),
  });
  return handleResponse(res);
}

export async function put(url, body) {
  const res = await fetch(`${getApiBase()}${url}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(body ?? {}),
  });
  return handleResponse(res);
}

export async function del(url) {
  const res = await fetch(`${getApiBase()}${url}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
    credentials: 'include',
  });
  return handleResponse(res);
}
