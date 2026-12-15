import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Top navigation bar with BugBuster Lab branding, primary links,
 * optional dark mode toggle, and Sign in / My Sites actions.
 */
export default function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const { user, quota, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBtnRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const remaining = quota?.remainingToday ?? 3;
  const limit = quota?.dailyLimit ?? 3;
  const quotaStatusClass =
    remaining === 0 ? 'status-fail' : remaining === 1 ? 'status-warning' : 'status-pass';

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand-logo" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3L19 7V12C19 16.5 16 20 12 21C8 20 5 16.5 5 12V7L12 3Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M9 12.2L11 14.2L15.2 10"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>BugBuster Lab</span>
        </Link>

        <nav className="nav-links-desktop" aria-label="Main">
          <a href="/#tools" className="nav-link">
            Tools
          </a>
          <NavLink to="/compare" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Compare
          </NavLink>
          <NavLink to="/pricing" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Pricing
          </NavLink>
          {user && (
            <NavLink to="/my-sites" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              My sites
            </NavLink>
          )}
        </nav>

        <div className="nav-actions">
          <Link
            to="/pricing"
            className={`status-badge ${quotaStatusClass} quota-nav-pill`}
            title={`Free plan: ${remaining} of ${limit} checks remaining today`}
            aria-label={`Free plan: ${remaining} of ${limit} checks left today`}
          >
            <span className="status-dot" aria-hidden="true" />
            <span>
              {remaining}/{limit} left
            </span>
          </Link>

          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
                <path
                  d="M12 2V4M12 20V22M4.93 4.93L6.34 6.34M17.66 17.66L19.07 19.07M2 12H4M20 12H22M4.93 19.07L6.34 17.66M17.66 6.34L19.07 4.93"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>

          {user ? (
            <div className="nav-links-desktop" style={{ gap: 8 }}>
              <Link to="/my-sites" className="btn btn-secondary">
                {user.name?.split(' ')[0] || 'Account'}
              </Link>
              <button type="button" className="btn btn-ghost" onClick={handleLogout}>
                Sign out
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn btn-primary">
              Sign in
            </Link>
          )}

          <button
            ref={menuBtnRef}
            type="button"
            className="icon-btn nav-mobile-toggle"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              {menuOpen ? (
                <path d="M6 6L18 18M6 18L18 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              ) : (
                <path d="M4 7H20M4 12H20M4 17H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-nav-drawer" className="nav-mobile-drawer" aria-label="Mobile navigation">
          <div style={{ padding: '4px 12px' }}>
            <span className={`status-badge ${quotaStatusClass}`}>
              <span className="status-dot" aria-hidden="true" />
              Free plan: {remaining} of {limit} checks left today
            </span>
          </div>
          <a href="/#tools" className="nav-link" onClick={() => setMenuOpen(false)}>
            Tools
          </a>
          <Link to="/compare" className="nav-link" onClick={() => setMenuOpen(false)}>
            Compare
          </Link>
          <Link to="/pricing" className="nav-link" onClick={() => setMenuOpen(false)}>
            Pricing
          </Link>
          {user ? (
            <>
              <Link to="/my-sites" className="nav-link" onClick={() => setMenuOpen(false)}>
                My sites &amp; reports
              </Link>
              <button type="button" className="btn btn-secondary" onClick={handleLogout}>
                Sign out
              </button>
            </>
          ) : (
            <Link to="/signup" className="btn btn-secondary" onClick={() => setMenuOpen(false)}>
              Create free account
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
