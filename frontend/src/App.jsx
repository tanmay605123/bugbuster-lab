import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import AnimatedBackground from './components/AnimatedBackground.jsx';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import LandingPage from './pages/LandingPage.jsx';

const ScanningPage = lazy(() => import('./pages/ScanningPage.jsx'));
const ResultsPage = lazy(() => import('./pages/ResultsPage.jsx'));
const ReportPage = lazy(() => import('./pages/ReportPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const SignupPage = lazy(() => import('./pages/SignupPage.jsx'));
const AuthCallbackPage = lazy(() => import('./pages/AuthCallbackPage.jsx'));
const ComparePage = lazy(() => import('./pages/ComparePage.jsx'));
const PricingPage = lazy(() => import('./pages/PricingPage.jsx'));
const MySitesPage = lazy(() => import('./pages/MySitesPage.jsx'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'));

function RouteLoader() {
  return (
    <div className="container section">
      <div className="card" style={{ padding: 28, textAlign: 'center' }} role="status" aria-live="polite">
        Loading…
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="app-shell">
            <a href="#main-content" className="skip-link">
              Skip to main content
            </a>
            <AnimatedBackground />
            <Navbar />
            <main id="main-content" className="main-content" tabIndex={-1}>
              <ErrorBoundary>
                <Suspense fallback={<RouteLoader />}>
                  <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/scan/:domain" element={<ScanningPage />} />
                    <Route path="/results/:token" element={<ResultsPage />} />
                    <Route path="/report/:token" element={<ReportPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/signup" element={<SignupPage />} />
                    <Route path="/auth/callback" element={<AuthCallbackPage />} />
                    <Route path="/compare" element={<ComparePage />} />
                    <Route path="/pricing" element={<PricingPage />} />
                    <Route path="/my-sites" element={<MySitesPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </ErrorBoundary>
            </main>
            <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
