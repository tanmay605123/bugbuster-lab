import { NavLink, useLocation } from 'react-router-dom';
import { hapticTap } from '../utils/native.js';

const TABS = [
  {
    to: '/',
    label: 'Home',
    match: (path) => path === '/' || path.startsWith('/scan'),
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m21 21-4.35-4.35" />
      </svg>
    ),
  },
  {
    to: '/history',
    label: 'History',
    match: (path) => path.startsWith('/history'),
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
        <path d="M12 7v5l3 2" />
      </svg>
    ),
  },
  {
    to: '/my-sites',
    label: 'Reports',
    match: (path) =>
      path.startsWith('/my-sites') ||
      path.startsWith('/results') ||
      path.startsWith('/report') ||
      path.startsWith('/compare'),
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 3v18h18" />
        <rect x="7" y="10" width="3" height="7" rx="1" />
        <rect x="12" y="6" width="3" height="11" rx="1" />
        <rect x="17" y="13" width="3" height="4" rx="1" />
      </svg>
    ),
  },
  {
    to: '/profile',
    label: 'Profile',
    match: (path) =>
      path.startsWith('/profile') ||
      path.startsWith('/settings') ||
      path.startsWith('/login') ||
      path.startsWith('/signup') ||
      path.startsWith('/pricing'),
    icon: (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M20 21a8 8 0 0 0-16 0" />
      </svg>
    ),
  },
];

/**
 * Native-style bottom tab bar shown on mobile viewports and inside Capacitor builds.
 */
export default function BottomTabBar() {
  const { pathname } = useLocation();

  return (
    <nav className="mobile-tab-bar" aria-label="Mobile navigation">
      {TABS.map((tab) => {
        const active = tab.match(pathname);
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={`mobile-tab-bar__item${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => hapticTap('light')}
          >
            {tab.icon}
            <span className="mobile-tab-bar__label">{tab.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
