import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext.jsx';
import { hapticTap } from '../utils/native.js';

function getPageTitle(pathname) {
  if (pathname === '/') return 'BugBuster Lab';
  if (pathname.startsWith('/scan/github')) return 'GitHub Doctor';
  if (pathname.startsWith('/scan')) return 'Scanning Site';
  if (pathname.startsWith('/results/github') || pathname.startsWith('/report/github')) return 'GitHub Report';
  if (pathname.startsWith('/results')) return 'Scan Results';
  if (pathname.startsWith('/report')) return 'Full Report';
  if (pathname.startsWith('/history')) return 'Scan History';
  if (pathname.startsWith('/my-sites') || pathname.startsWith('/dashboard')) return 'Dashboard';
  if (pathname.startsWith('/profile') || pathname.startsWith('/settings')) return 'Profile & Settings';
  if (pathname.startsWith('/compare')) return 'Compare';
  if (pathname.startsWith('/pricing')) return 'Plans & Pricing';
  if (pathname.startsWith('/login')) return 'Sign In';
  if (pathname.startsWith('/signup')) return 'Create Account';
  return 'BugBuster Lab';
}

const ROOT_TABS = new Set(['/', '/history', '/my-sites', '/dashboard', '/profile']);

/**
 * Native-style sticky mobile header with back navigation and subtle scroll collapse.
 */
export default function MobileHeader() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 12);
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const showBack = !ROOT_TABS.has(pathname);
  const title = getPageTitle(pathname);

  function handleBack() {
    hapticTap('light');
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  }

  return (
    <header className={`mobile-header${scrolled ? ' is-scrolled' : ''}`}>
      <div className="mobile-header__inner">
        <div className="mobile-header__left">
          {showBack ? (
            <button
              type="button"
              className="mobile-header__back"
              onClick={handleBack}
              aria-label="Go back"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
              <span>Back</span>
            </button>
          ) : (
            <Link to="/" className="mobile-header__brand" aria-label="BugBuster Lab home" onClick={() => hapticTap('light')}>
              <span className="brand-mark" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2 4 6v6c0 5.25 3.4 9.74 8 11 4.6-1.26 8-5.75 8-11V6l-8-4Z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </span>
              <span className="mobile-header__title">{title}</span>
            </Link>
          )}
        </div>

        {showBack && <span className="mobile-header__center">{title}</span>}

        <div className="mobile-header__right">
          <button
            type="button"
            className="mobile-header__icon-btn"
            onClick={() => {
              hapticTap('light');
              toggleTheme();
            }}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? (
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41" />
              </svg>
            ) : (
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
