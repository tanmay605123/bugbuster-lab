import { createContext, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'bb_ui_lang';

const TRANSLATIONS = {
  en: {
    nav_tools: 'Tools',
    nav_compare: 'Compare',
    nav_pricing: 'Pricing',
    nav_api: 'API Docs',
    nav_dashboard: 'Dashboard',
    nav_signin: 'Sign in',
    nav_signout: 'Sign out',
    mode_website: 'Website Tester',
    mode_github: 'GitHub Doctor',
    hero_website_title_1: 'Bust every website bug',
    hero_website_title_2: 'in seconds',
    hero_website_sub:
      'Scan any web address for speed, SEO, security, accessibility, and traffic issues — with plain-language steps to fix every single one.',
    hero_github_title_1: 'Diagnose & upgrade your GitHub',
    hero_github_title_2: 'in seconds',
    hero_github_sub:
      'Audit any GitHub profile and repositories for documentation, secret leaks, security, activity, and portfolio polish — plus AI-ready fixes.',
    btn_test_site: 'Test my website',
    btn_diagnose_gh: 'Diagnose GitHub',
    try_label: 'Try:',
    consent_notice:
      'Passive checks only · Only scan websites or GitHub accounts you own or have permission to audit.',
  },
  hi: {
    nav_tools: 'टूल्स',
    nav_compare: 'तुलना करें',
    nav_pricing: 'प्लान्स',
    nav_api: 'API डॉक्स',
    nav_dashboard: 'डैशबोर्ड',
    nav_signin: 'साइन इन',
    nav_signout: 'साइन आउट',
    mode_website: 'वेबसाइट टेस्टर',
    mode_github: 'GitHub डॉक्टर',
    hero_website_title_1: 'हर वेबसाइट बग को ठीक करें',
    hero_website_title_2: 'कुछ ही सेकंड में',
    hero_website_sub:
      'स्पीड, SEO, सुरक्षा, एक्सेसिबिलिटी और ट्रैफ़िक के लिए किसी भी वेबसाइट को स्कैन करें — आसान भाषा में समाधान के साथ।',
    hero_github_title_1: 'अपनी GitHub प्रोफ़ाइल सुधारें',
    hero_github_title_2: 'कुछ ही सेकंड में',
    hero_github_sub:
      'डॉक्यूमेंटेशन, सीक्रेट लीक, सुरक्षा, गतिविधि और पोर्टफोलियो के लिए किसी भी GitHub प्रोफ़ाइल का ऑडिट करें — AI सुझावों के साथ।',
    btn_test_site: 'वेबसाइट जांचें',
    btn_diagnose_gh: 'GitHub जांचें',
    try_label: 'उदाहरण:',
    consent_notice:
      'केवल पैसिव जांच · केवल उन्हीं वेबसाइटों या GitHub खातों को स्कैन करें जिनका स्वामित्व या अनुमति आपके पास है।',
  },
};

const I18nContext = createContext({
  lang: 'en',
  setLang: () => {},
  t: (k) => TRANSLATIONS.en[k] || k,
});

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = window.localStorage?.getItem(STORAGE_KEY);
      return saved === 'hi' ? 'hi' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    try {
      window.localStorage?.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setLang = (next) => setLangState(next === 'hi' ? 'hi' : 'en');
  const t = (key) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
