import { lazy, Suspense, useEffect, useRef } from 'react';
import { BrowserRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { App as CapApp } from '@capacitor/app';
import { Keyboard } from '@capacitor/keyboard';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { I18nProvider } from './context/I18nContext.jsx';
import { ScanExperienceProvider } from './context/ScanExperienceContext.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import AnimatedBackground from './components/AnimatedBackground.jsx';
import Navbar from './components/Navbar.jsx';
import MobileHeader from './components/MobileHeader.jsx';
import OfflineBanner from './components/OfflineBanner.jsx';
import BottomTabBar from './components/BottomTabBar.jsx';
import Footer from './components/Footer.jsx';
import BugBusterChat from './components/BugBusterChat.jsx';
import AppUpdateModal from './components/AppUpdateModal.jsx';
import LandingPage from './pages/LandingPage.jsx';
import { isNativeApp } from './utils/native.js';

const ScanningPage = lazy(() => import('./pages/ScanningPage.jsx'));
const GitHubScanPage = lazy(() => import('./pages/GitHubScanPage.jsx'));
const ResultsPage = lazy(() => import('./pages/ResultsPage.jsx'));
const ReportPage = lazy(() => import('./pages/ReportPage.jsx'));
const GitHubReportPage = lazy(() => import('./pages/GitHubReportPage.jsx'));
const GitHubConnectPage = lazy(() => import('./pages/GitHubConnectPage.jsx'));
const SecretRescuePage = lazy(() => import('./pages/SecretRescuePage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const SignupPage = lazy(() => import('./pages/SignupPage.jsx'));
const AuthCallbackPage = lazy(() => import('./pages/AuthCallbackPage.jsx'));
const ComparePage = lazy(() => import('./pages/ComparePage.jsx'));
const LeaderboardPage = lazy(() => import('./pages/LeaderboardPage.jsx'));
const ApiDocsPage = lazy(() => import('./pages/ApiDocsPage.jsx'));
const ToolLandingPage = lazy(() => import('./pages/ToolLandingPage.jsx'));
const BlogIndexPage = lazy(() => import('./pages/BlogIndexPage.jsx'));
const BlogArticlePage = lazy(() => import('./pages/BlogArticlePage.jsx'));
const AccountRecoveryPage = lazy(() => import('./pages/AccountRecoveryPage.jsx'));
const LegalPage = lazy(() => import('./pages/LegalPage.jsx'));
const PricingPage = lazy(() => import('./pages/PricingPage.jsx'));
const MySitesPage = lazy(() => import('./pages/MySitesPage.jsx'));
const HistoryPage = lazy(() => import('./pages/HistoryPage.jsx'));
const ProfileSettingsPage = lazy(() => import('./pages/ProfileSettingsPage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

const ROOT_TAB_PATHS = new Set(['/', '/history', '/my-sites', '/dashboard', '/profile']);

function RouteLoader() {
  return (
    <div className="container section">
      <div className="card skeleton-card" style={{ padding: 28 }}>
        <div className="skeleton-line skeleton-line--lg" />
        <div className="skeleton-line skeleton-line--sm" />
      </div>
    </div>
  );
}

/**
 * Native Capacitor hardware-back, OAuth deep-link, keyboard scroll, and edge swipe-back handler.
 */
function MobileRuntimeBridge({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const edgeSwipeStartRef = useRef(null);

  useEffect(() => {
    if (isNativeApp()) {
      document.body.classList.add('native-platform');
    } else {
      document.body.classList.remove('native-platform');
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  useEffect(() => {
    if (!isNativeApp()) return undefined;

    const backPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (!ROOT_TAB_PATHS.has(location.pathname) && (canGoBack || window.history.length > 1)) {
        navigate(-1);
        return;
      }
      if (location.pathname !== '/') {
        navigate('/');
        return;
      }
      CapApp.exitApp();
    });

    const urlPromise = CapApp.addListener('appUrlOpen', ({ url }) => {
      if (!url) return;
      try {
        const parsed = new URL(url);
        if (parsed.pathname.includes('auth/callback') || parsed.host === 'auth') {
          navigate(`/auth/callback${parsed.search}${parsed.hash}`);
        }
      } catch {
        // Ignore malformed deep link URL
      }
    });

    const kbPromise = Keyboard.addListener('keyboardWillShow', () => {
      const active = document.activeElement;
      if (active && typeof active.scrollIntoView === 'function') {
        setTimeout(() => {
          active.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 60);
      }
    });

    return () => {
      backPromise.then((h) => h.remove()).catch(() => {});
      urlPromise.then((h) => h.remove()).catch(() => {});
      kbPromise.then((h) => h.remove()).catch(() => {});
    };
  }, [location.pathname, navigate]);

  function handleTouchStart(e) {
    if (ROOT_TAB_PATHS.has(location.pathname)) return;
    const touch = e.touches[0];
    if (touch && touch.clientX <= 26) {
      edgeSwipeStartRef.current = { x: touch.clientX, y: touch.clientY };
    } else {
      edgeSwipeStartRef.current = null;
    }
  }

  function handleTouchEnd(e) {
    const start = edgeSwipeStartRef.current;
    edgeSwipeStartRef.current = null;
    if (!start) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    if (dx > 72 && dy < 48) {
      navigate(-1);
    }
  }

  return (
    <div
      className="app-shell"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {children}
    </div>
  );
}

function AppRoutes() {
  const location = useLocation();
  return (
    <div key={location.pathname} className="page-transition">
      <Suspense fallback={<RouteLoader />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/scan/website/:domain" element={<ScanningPage />} />
          <Route path="/scan/github/:username" element={<GitHubScanPage />} />
          <Route path="/scan/:domain" element={<ScanningPage />} />
          <Route path="/results/github/:token" element={<GitHubReportPage />} />
          <Route path="/report/github/:token" element={<GitHubReportPage />} />
          <Route path="/github/connect" element={<GitHubConnectPage />} />
          <Route path="/rescue/:findingId" element={<SecretRescuePage />} />
          <Route path="/results/:token" element={<ResultsPage />} />
          <Route path="/report/:token" element={<ReportPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/leaderboard" element={<LeaderboardPage />} />
          <Route path="/docs" element={<ApiDocsPage />} />
          <Route path="/docs/api" element={<ApiDocsPage />} />
          <Route path="/website-speed-test" element={<ToolLandingPage toolSlug="website-speed-test" />} />
          <Route path="/seo-checker" element={<ToolLandingPage toolSlug="seo-checker" />} />
          <Route path="/accessibility-checker-wcag" element={<ToolLandingPage toolSlug="accessibility-checker-wcag" />} />
          <Route path="/website-security-scanner" element={<ToolLandingPage toolSlug="website-security-scanner" />} />
          <Route path="/github-profile-analyzer" element={<ToolLandingPage toolSlug="github-profile-analyzer" />} />
          <Route path="/broken-link-checker" element={<ToolLandingPage toolSlug="broken-link-checker" />} />
          <Route path="/blog" element={<BlogIndexPage />} />
          <Route path="/blog/:slug" element={<BlogArticlePage />} />
          <Route path="/forgot-password" element={<AccountRecoveryPage mode="forgot" />} />
          <Route path="/reset-password" element={<AccountRecoveryPage mode="reset" />} />
          <Route path="/verify-email" element={<AccountRecoveryPage mode="verify" />} />
          <Route path="/privacy" element={<LegalPage type="privacy" />} />
          <Route path="/terms" element={<LegalPage type="terms" />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/my-sites" element={<MySitesPage />} />
          <Route path="/dashboard" element={<MySitesPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/profile" element={<ProfileSettingsPage />} />
          <Route path="/settings" element={<ProfileSettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </div>
  );
}

/**
 * Root application router and shell for BugBuster Lab (Web + iOS/Android Capacitor).
 */
export default function App() {
  return (
    <I18nProvider>
      <ScanExperienceProvider>
        <ThemeProvider>
          <AuthProvider>
            <BrowserRouter>
              <MobileRuntimeBridge>
                <a href="#main-content" className="skip-link">
                  Skip to main content
                </a>
                <AnimatedBackground />
                <Navbar />
                <MobileHeader />
                <OfflineBanner />
                <main id="main-content" className="main-content" tabIndex={-1}>
                  <ErrorBoundary>
                    <AppRoutes />
                  </ErrorBoundary>
                </main>
                <Footer />
                <BottomTabBar />
                <BugBusterChat />
                <AppUpdateModal />
              </MobileRuntimeBridge>
            </BrowserRouter>
          </AuthProvider>
        </ThemeProvider>
      </ScanExperienceProvider>
    </I18nProvider>
  );
}
