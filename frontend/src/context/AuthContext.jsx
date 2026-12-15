import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../utils/api.js';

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
  loading: true,
  setQuota: () => {},
  refreshQuota: async () => {},
  login: async () => {},
  signup: async () => {},
  signInWithGoogle: async () => {},
  completeGoogleSession: async () => {},
  logout: () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [quota, setQuota] = useState(DEFAULT_QUOTA);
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
    const token = getStoredToken();
    if (!token) {
      refreshQuota(null).finally(() => setLoading(false));
      return;
    }

    apiRequest('/api/auth/me', { token })
      .then((data) => {
        setUser(data.user || null);
        if (data.quota) {
          setQuota(data.quota);
        }
      })
      .catch(() => {
        setStoredToken(null);
        setUser(null);
        return refreshQuota(null);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [refreshQuota]);

  const login = async ({ email, password, remember = true }) => {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setStoredToken(data.token, remember);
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
    setStoredToken(data.token, true);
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
        'Google Sign-In is wired, but the Google provider is currently disabled in Supabase. Enable Google in Supabase Dashboard → Authentication → Providers → Google (with your Google OAuth Client ID & Secret) to let users sign in with Google.'
      );
    }

    const supabase = await getBrowserSupabase();
    if (!supabase) {
      throw new Error('Could not initialize Google Sign-In client.');
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      throw new Error(error.message || 'Could not start Google Sign-In.');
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

    setStoredToken(session.access_token, true);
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
        loading,
        setQuota,
        refreshQuota,
        login,
        signup,
        signInWithGoogle,
        completeGoogleSession,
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
