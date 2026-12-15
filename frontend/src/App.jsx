import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import AnimatedBackground from './components/AnimatedBackground.jsx';
import Navbar from './components/Navbar.jsx';
import Footer from './components/Footer.jsx';
import LandingPage from './pages/LandingPage.jsx';
import ScanningPage from './pages/ScanningPage.jsx';
import ResultsPage from './pages/ResultsPage.jsx';
import ReportPage from './pages/ReportPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import SignupPage from './pages/SignupPage.jsx';
import AuthCallbackPage from './pages/AuthCallbackPage.jsx';
import ComparePage from './pages/ComparePage.jsx';
import PricingPage from './pages/PricingPage.jsx';
import MySitesPage from './pages/MySitesPage.jsx';

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="app-shell">
            <AnimatedBackground />
            <Navbar />
            <main className="main-content">
              <ErrorBoundary>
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
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </ErrorBoundary>
            </main>
            <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
