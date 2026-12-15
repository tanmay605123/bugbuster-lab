import { createContext, useContext, useEffect, useState } from 'react';
import { getThemePref, setThemePref as saveThemePref } from '../utils/secureStorage.js';
import { syncNativeStatusBar } from '../utils/native.js';

const ThemeContext = createContext({
  theme: 'light',
  themePref: 'system',
  setThemePreference: () => {},
  toggleTheme: () => {},
});

function getSystemDark() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  );
}

export function ThemeProvider({ children }) {
  const [themePref, setThemePrefState] = useState(() => {
    try {
      const legacy = window.localStorage?.getItem('bugbuster_theme');
      if (legacy === 'dark' || legacy === 'light') return legacy;
    } catch {
      // Ignore
    }
    return 'system';
  });

  const [systemDark, setSystemDark] = useState(getSystemDark);

  useEffect(() => {
    getThemePref().then((saved) => {
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setThemePrefState(saved);
      }
    });

    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const theme = themePref === 'system' ? (systemDark ? 'dark' : 'light') : themePref;

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.setAttribute('data-theme', 'dark');
    } else {
      root.removeAttribute('data-theme');
    }
    syncNativeStatusBar(theme);
  }, [theme]);

  const setThemePreference = (nextPref) => {
    setThemePrefState(nextPref);
    saveThemePref(nextPref);
    try {
      if (nextPref === 'system') {
        window.localStorage?.removeItem('bugbuster_theme');
      } else {
        window.localStorage?.setItem('bugbuster_theme', nextPref);
      }
    } catch {
      // Ignore
    }
  };

  const toggleTheme = () => {
    setThemePreference(theme === 'dark' ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider value={{ theme, themePref, setThemePreference, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
