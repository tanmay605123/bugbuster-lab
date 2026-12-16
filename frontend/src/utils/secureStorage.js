import { Preferences } from '@capacitor/preferences';

const TOKEN_KEY = 'bb_auth_token';
const CLIENT_ID_KEY = 'bb_client_id';
const THEME_KEY = 'bb_theme_pref';
const HAPTICS_KEY = 'bb_haptics_enabled';
const HISTORY_KEY = 'bb_scan_history_v1';
const MODE_KEY = 'bb_last_scan_mode';

const memoryStore = {
  token: null,
  clientId: null,
  themePref: 'system',
  hapticsEnabled: true,
  history: [],
  scanMode: 'website',
  initialized: false,
};

function generateClientId() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `bb_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Hydrates in-memory secure storage from @capacitor/preferences at startup.
 * Removes any legacy auth token from localStorage so tokens are never stored there.
 */
export async function initSecureStorage() {
  if (memoryStore.initialized) return memoryStore;
  try {
    try {
      window.localStorage?.removeItem('bugbuster_token');
      window.sessionStorage?.removeItem('bugbuster_token');
    } catch {
      // Ignore storage access restrictions
    }

    const [tok, cid, theme, haptics, hist, mode] = await Promise.all([
      Preferences.get({ key: TOKEN_KEY }),
      Preferences.get({ key: CLIENT_ID_KEY }),
      Preferences.get({ key: THEME_KEY }),
      Preferences.get({ key: HAPTICS_KEY }),
      Preferences.get({ key: HISTORY_KEY }),
      Preferences.get({ key: MODE_KEY }),
    ]);

    memoryStore.token = tok.value || null;
    if (cid.value) {
      memoryStore.clientId = cid.value;
    } else {
      memoryStore.clientId = generateClientId();
      await Preferences.set({ key: CLIENT_ID_KEY, value: memoryStore.clientId });
    }

    memoryStore.themePref = theme.value || 'system';
    memoryStore.hapticsEnabled = haptics.value !== 'false';
    if (mode.value === 'github' || mode.value === 'website') {
      memoryStore.scanMode = mode.value;
    } else {
      try {
        const ls = window.localStorage?.getItem(MODE_KEY);
        if (ls === 'github' || ls === 'website') memoryStore.scanMode = ls;
      } catch {
        // Ignore
      }
    }

    if (hist.value) {
      try {
        const parsed = JSON.parse(hist.value);
        if (Array.isArray(parsed)) memoryStore.history = parsed;
      } catch {
        memoryStore.history = [];
      }
    }
  } catch {
    if (!memoryStore.clientId) memoryStore.clientId = generateClientId();
  }
  memoryStore.initialized = true;
  return memoryStore;
}

export function getAuthTokenSync() {
  return memoryStore.token;
}

export async function getAuthToken() {
  if (!memoryStore.initialized) await initSecureStorage();
  return memoryStore.token;
}

export async function setAuthToken(token, persist = true) {
  memoryStore.token = token || null;
  try {
    if (token && persist) {
      await Preferences.set({ key: TOKEN_KEY, value: token });
    } else {
      await Preferences.remove({ key: TOKEN_KEY });
    }
  } catch {
    // Ignore preference write failure
  }
}

export function getClientIdSync() {
  if (!memoryStore.clientId) {
    memoryStore.clientId = generateClientId();
    Preferences.set({ key: CLIENT_ID_KEY, value: memoryStore.clientId }).catch(() => {});
  }
  return memoryStore.clientId;
}

export async function getThemePref() {
  if (!memoryStore.initialized) await initSecureStorage();
  return memoryStore.themePref;
}

export async function setThemePref(pref) {
  memoryStore.themePref = pref;
  try {
    await Preferences.set({ key: THEME_KEY, value: pref });
  } catch {
    // Ignore
  }
}

export function getHapticsEnabledSync() {
  return memoryStore.hapticsEnabled;
}

export async function setHapticsEnabled(enabled) {
  memoryStore.hapticsEnabled = Boolean(enabled);
  try {
    await Preferences.set({ key: HAPTICS_KEY, value: enabled ? 'true' : 'false' });
  } catch {
    // Ignore
  }
}

export async function getCachedHistory() {
  if (!memoryStore.initialized) await initSecureStorage();
  return memoryStore.history;
}

export function getScanModeSync() {
  try {
    const ls = window.localStorage?.getItem(MODE_KEY);
    if (ls === 'github' || ls === 'website') {
      memoryStore.scanMode = ls;
    }
  } catch {
    // Ignore
  }
  return memoryStore.scanMode || 'website';
}

export async function setScanMode(mode) {
  const normalized = mode === 'github' ? 'github' : 'website';
  memoryStore.scanMode = normalized;
  try {
    window.localStorage?.setItem(MODE_KEY, normalized);
  } catch {
    // Ignore
  }
  try {
    await Preferences.set({ key: MODE_KEY, value: normalized });
  } catch {
    // Ignore
  }
}

export async function saveScanToHistory(report) {
  if (!report || (!report.domain && !report.username)) return memoryStore.history;
  if (!memoryStore.initialized) await initSecureStorage();

  const isGithub = report.mode === 'github' || Boolean(report.username && !report.domain);
  const entry = {
    mode: isGithub ? 'github' : 'website',
    shareToken: report.shareToken || `local_${Date.now()}`,
    domain: report.domain || report.username,
    username: report.username || null,
    overallScore: report.overallScore,
    categoryScores: report.categoryScores || report.subScores,
    testedAt: report.testedAt || new Date().toISOString(),
    report,
  };

  const filtered = memoryStore.history.filter(
    (item) => item.shareToken !== entry.shareToken
  );
  memoryStore.history = [entry, ...filtered].slice(0, 25);

  try {
    await Preferences.set({
      key: HISTORY_KEY,
      value: JSON.stringify(memoryStore.history),
    });
  } catch {
    // Ignore cache overflow
  }
  return memoryStore.history;
}

export async function getCachedReportByToken(token) {
  if (!token) return null;
  if (!memoryStore.initialized) await initSecureStorage();
  const match = memoryStore.history.find((item) => item.shareToken === token);
  return match?.report || null;
}

export async function clearCachedHistory() {
  memoryStore.history = [];
  try {
    await Preferences.remove({ key: HISTORY_KEY });
  } catch {
    // Ignore
  }
}
