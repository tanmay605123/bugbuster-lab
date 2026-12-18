import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, buildApiUrl, setStoredToken } from '../utils/api.js';
import { getAuthToken, initSecureStorage } from '../utils/secureStorage.js';
import {
  checkNetworkOnline,
  hideNativeSplash,
  isNativeApp,
  openExternalUrl,
  subscribeNetworkChanges,
} from '../utils/native.js';

const DEFAULT_QUOTA = {
  plan: 'free',
  dailyLimit: 3,
  usedToday: 0,
  remainingToday: 3,
  resetAt: null,
};

const AuthContext = createContext({
  user: null,
  quota: DEFAULT_QUOTA,
  isOnline: true,
  loading: true,
  setQuota: () => {},
  refreshQuota: async () => {},
  login: async () => {},
  signup: async () => {},
  signInWithGoogle: async () => {},
  signInWithGitHub: async () => {},
  completeGoogleSession: async () => {},
  completeDirectTokenSession: async () => {},
  logout: () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [quota, setQuota] = useState(DEFAULT_QUOTA);
  const [isOnline, setIsOnline] = useState(true);
  const [loading, setLoading] = useState(true);

  const refreshQuota = useCallback(async (overrideToken) => {
    try {
      const data = await apiRequest('/api/quota', { token: overrideToken });
      if (data && typeof data.remainingToday === 'number') {
        setQuota(data);
      }
    } catch {
      // Keep previous quota state if network check fails
    }
  }, []);

  useEffect(() => {
    checkNetworkOnline().then(setIsOnline);
    const unsub = subscribeNetworkChanges(setIsOnline);
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await initSecureStorage();
      const token = await getAuthToken();
      if (!token) {
        await refreshQuota(null);
        return;
      }

      try {
        const data = await apiRequest('/api/auth/me', { token });
        if (!active) return;
        setUser(data.user || null);
        if (data.quota) setQuota(data.quota);
      } catch (err) {
        // Keep session if offline (status 0/408), clear only on 401
        if (err?.status === 401) {
          await setStoredToken(null);
          if (active) setUser(null);
          await refreshQuota(null);
        }
      }
    })().finally(() => {
      if (active) setLoading(false);
      hideNativeSplash();
    });

    return () => {
      active = false;
    };
  }, [refreshQuota]);

  const login = async ({ email, password, remember = true }) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    await setStoredToken(data.token, remember);
    setUser(data.user);
    if (data.quota) {
      setQuota(data.quota);
    } else {
      await refreshQuota(data.token);
    }
    return data.user;
  };

  const signup = async ({ name, email, password }) => {
    const data = await apiRequest('/api/auth/signup', {
      method: 'POST',
      body: { name, email, password },
    });
    await setStoredToken(data.token, true);
    setUser(data.user);
    if (data.quota) {
      setQuota(data.quota);
    } else {
      await refreshQuota(data.token);
    }
    return data.user;
  };

  const signInWithGoogle = async () => {
    const { getAuthConfig, getBrowserSupabase } = await import('../utils/supabaseClient.js');
    const cfg = await getAuthConfig({ forceRefresh: true });
    if (!cfg?.supabaseEnabled) {
      throw new Error('Supabase Auth is not configured on the server.');
    }
    if (!cfg.googleEnabled) {
      throw new Error(
        'Google Sign-In is disabled in Supabase Auth settings. Enable Google provider to continue.'
      );
    }

    const supabase = await getBrowserSupabase();
    if (!supabase) {
      throw new Error('Could not initialize Google Sign-In client.');
    }

    const native = isNativeApp();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: native
          ? 'com.bugbusterlab.app://auth/callback'
          : `${window.location.origin}/auth/callback`,
        skipBrowserRedirect: native,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      throw new Error(error.message || 'Could not start Google Sign-In.');
    }
    if (native && data?.url) {
      await openExternalUrl(data.url);
    }
  };

  const completeGoogleSession = useCallback(async () => {
    const { getBrowserSupabase } = await import('../utils/supabaseClient.js');
    const supabase = await getBrowserSupabase();
    if (!supabase) {
      throw new Error('Supabase client is not configured.');
    }

    const url = new URL(window.location.href);
    const errDesc = url.searchParams.get('error_description') || url.searchParams.get('error');
    if (errDesc) {
      throw new Error(errDesc);
    }

    const code = url.searchParams.get('code');
    let session = null;

    const { data: initial } = await supabase.auth.getSession();
    session = initial?.session || null;

    if (!session && code) {
      const { data: exchanged, error: exErr } = await supabase.auth.exchangeCodeForSession(code);
      if (exErr) throw new Error(exErr.message);
      session = exchanged?.session || null;
    }

    if (!session?.access_token) {
      throw new Error('Could not verify your Google sign-in session. Please try again.');
    }

    await setStoredToken(session.access_token, true);
    const synced = await apiRequest('/api/auth/google/sync', {
      method: 'POST',
      token: session.access_token,
    });
    setUser(synced.user);
    if (synced.quota) {
      setQuota(synced.quota);
    }
    return synced.user;
  }, []);

  const completeDirectTokenSession = useCallback(async (token) => {
    if (!token) throw new Error('Missing GitHub authentication token.');
    await setStoredToken(token, true);
    const data = await apiRequest('/api/auth/me', { token });
    setUser(data.user || null);
    if (data.quota) setQuota(data.quota);
    return data.user;
  }, []);

  const signInWithGitHub = async ({ next = '/my-sites' } = {}) => {
    const st = await apiRequest('/api/auth/github/status').catch(() => ({ oauthConfigured: false }));
    if (st?.oauthConfigured) {
      const startUrl = buildApiUrl(`/api/auth/github/start?purpose=login&next=${encodeURIComponent(next)}`);
      if (isNativeApp()) {
        await openExternalUrl(startUrl);
      } else {
        window.location.href = startUrl;
      }
      return;
    }

    const { getAuthConfig, getBrowserSupabase } = await import('../utils/supabaseClient.js');
    const cfg = await getAuthConfig({ forceRefresh: true }).catch(() => ({}));
    if (cfg?.supabaseEnabled && cfg?.githubSupabaseEnabled) {
      const supabase = await getBrowserSupabase();
      if (supabase) {
        const native = isNativeApp();
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'github',
          options: {
            redirectTo: native
              ? 'com.bugbusterlab.app://auth/callback'
              : `${window.location.origin}/auth/callback?provider=github&next=${encodeURIComponent(next)}`,
            skipBrowserRedirect: native,
          },
        });
        if (error) throw new Error(error.message || 'Could not start GitHub Sign-In.');
        if (native && data?.url) await openExternalUrl(data.url);
        return;
      }
    }

    const err = new Error(
      'GitHub OAuth is not configured yet. Add GITHUB_OAUTH_CLIENT_ID and GITHUB_OAUTH_CLIENT_SECRET in Vercel Environment Variables (or enable GitHub in Supabase Auth) to enable GitHub Login & Sign Up.'
    );
    err.code = 'GITHUB_NOT_CONFIGURED';
    throw err;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    import('../utils/supabaseClient.js')
      .then(({ getBrowserSupabase }) => getBrowserSupabase())
      .then((sb) => sb?.auth?.signOut())
      .catch(() => {});
    refreshQuota(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        quota,
        isOnline,
        loading,
        setQuota,
        refreshQuota,
        login,
        signup,
        signInWithGoogle,
        signInWithGitHub,
        completeGoogleSession,
        completeDirectTokenSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
