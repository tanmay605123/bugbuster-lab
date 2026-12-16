import { Capacitor } from '@capacitor/core';
import {
  getAuthToken,
  getAuthTokenSync,
  getClientIdSync,
  setAuthToken,
} from './secureStorage.js';

const HOSTED_API_ORIGIN = 'https://bugbuster-lab.vercel.app';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (Capacitor.isNativePlatform() ? HOSTED_API_ORIGIN : '')
).replace(/\/$/, '');

export function buildApiUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getStoredToken() {
  return getAuthTokenSync();
}

export async function setStoredToken(token, remember = true) {
  await setAuthToken(token, remember);
}

export async function apiRequest(path, { method = 'GET', body, token, timeoutMs = 20000 } = {}) {
  const authToken = token !== undefined ? token : await getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    'X-Client-Id': getClientIdSync(),
  };
  if (Capacitor.isNativePlatform()) {
    headers['X-App-Version'] = '2.0.0';
  }
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res;
  try {
    res = await fetch(buildApiUrl(path), {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (networkErr) {
    clearTimeout(timer);
    if (networkErr?.name === 'AbortError') {
      const err = new Error('The request timed out. Please check your connection and try again.');
      err.status = 408;
      throw err;
    }
    const err = new Error('Network unavailable. Check your internet connection and try again.');
    err.status = 0;
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || data.message || `Request failed (${res.status})`);
    error.status = res.status;
    error.field = data.field;
    error.code = data.code;
    error.quota = data.quota;
    error.payload = data;
    throw error;
  }
  return data;
}
