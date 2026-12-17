import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LandingPage } from './pages/LandingPage';
import {
  AcceptInvitePage,
  ForgotPasswordPage,
  LoginPage,
  SignupPage,
  VerifyOtpPage,
} from './pages/AuthPages';
import { CitizenDashboardPage } from './pages/CitizenDashboardPage';
import { ReportIssuePage } from './pages/ReportIssuePage';
import { MyRequestsPage } from './pages/MyRequestsPage';
import { CityMapPage } from './pages/CityMapPage';
import { IssueDetailPage } from './pages/IssueDetailPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { RecurringIntelligencePage } from './pages/RecurringIntelligencePage';
import { AuthorityPortalPage } from './pages/AuthorityPortalPage';
import { AdminConsolePage } from './pages/AdminConsolePage';
import type { UserRole } from '../shared/types';

const RequireAuth: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1020] text-sm text-slate-400">
        Verifying FIXTRACE session…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
};

const RequireRole: React.FC<{ roles: UserRole[]; children: React.ReactElement }> = ({
  roles,
  children,
}) => {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1020] text-sm text-slate-400">
        Verifying privileges…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return children;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/verify-email" element={<VerifyOtpPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route path="/map" element={<CityMapPage />} />
          <Route path="/recurring" element={<RecurringIntelligencePage />} />
          <Route path="/issues/:code" element={<IssueDetailPage />} />

          {/* Authenticated Citizen+ Routes (Never accessible without login) */}
          <Route
            path="/dashboard"
            element={
              <RequireAuth>
                <CitizenDashboardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/report"
            element={
              <RequireAuth>
                <ReportIssuePage />
              </RequireAuth>
            }
          />
          <Route
            path="/my-requests"
            element={
              <RequireAuth>
                <MyRequestsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/notifications"
            element={
              <RequireAuth>
                <NotificationsPage />
              </RequireAuth>
            }
          />

          {/* Role-Restricted Authority Portal */}
          <Route
            path="/authority"
            element={
              <RequireRole roles={['AUTHORITY', 'ADMIN']}>
                <AuthorityPortalPage />
              </RequireRole>
            }
          />

          {/* Role-Restricted Admin Console */}
          <Route
            path="/admin"
            element={
              <RequireRole roles={['ADMIN']}>
                <AdminConsolePage />
              </RequireRole>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
