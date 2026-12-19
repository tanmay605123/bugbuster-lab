import { createContext, useContext, useState } from 'react';

const MODE_STORAGE_KEY = 'bb_experience_mode';

const ScanExperienceContext = createContext({
  experienceMode: 'beginner', // 'beginner' | 'expert'
  setExperienceMode: () => {},
  activeReportContext: null,
  setActiveReportContext: () => {},
});

export function ScanExperienceProvider({ children }) {
  const [experienceMode, setExperienceModeState] = useState(() => {
    try {
      const saved = window.localStorage?.getItem(MODE_STORAGE_KEY);
      return saved === 'expert' ? 'expert' : 'beginner';
    } catch {
      return 'beginner';
    }
  });

  const [activeReportContext, setActiveReportContext] = useState(null);

  const setExperienceMode = (mode) => {
    const clean = mode === 'expert' ? 'expert' : 'beginner';
    setExperienceModeState(clean);
    try {
      window.localStorage?.setItem(MODE_STORAGE_KEY, clean);
    } catch {
      // ignore
    }
  };

  return (
    <ScanExperienceContext.Provider
      value={{
        experienceMode,
        setExperienceMode,
        activeReportContext,
        setActiveReportContext,
      }}
    >
      {children}
    </ScanExperienceContext.Provider>
  );
}

export function useScanExperience() {
  return useContext(ScanExperienceContext);
}
