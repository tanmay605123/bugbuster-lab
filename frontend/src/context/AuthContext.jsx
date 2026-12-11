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

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    refreshQuota(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, quota, loading, setQuota, refreshQuota, login, signup, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
