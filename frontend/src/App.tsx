import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import ThemeProvider from './context/ThemeProvider'
import AuthProvider from './context/AuthProvider'
import AuthLayout from './components/auth/AuthLayout'
import ProtectedRoute, { GuestRoute, RootRedirect } from './components/ProtectedRoute'
import Login from './pages/public/Login'
import Signup from './pages/public/Signup'
import ForgotPassword from './pages/public/ForgotPassword'
import ResetPassword from './pages/public/ResetPassword'
import AppLayout from './components/layout/AppLayout'
import Dashboard from './pages/app/Dashboard'
import Sos from './pages/app/Sos'
import Forecast from './pages/app/Forecast'
import ReportPollution from './pages/app/ReportPollution'
import MyReports from './pages/app/MyReports'
import ReportsManagement from './pages/admin/ReportsManagement'

/**
 * The query (?station=<id>) is set when opening the forecast for a specific station
 * from the dashboard or Ctrl+K. Keying on it re-mounts the page so it reads the newly
 * selected station even if the forecast page is already open.
 */
function ForecastRoute() {
  const { search } = useLocation()
  return <Forecast key={search} />
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route element={<AuthLayout />}>
              {/* Signed-in users are sent on to /app. */}
              <Route element={<GuestRoute />}>
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
              </Route>
              {/* Reachable either way, so an emailed link always works. */}
              <Route path="/reset-password" element={<ResetPassword />} />
            </Route>

            {/* Every /app page renders inside the shell (sidebar + top bar). */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/app" element={<Dashboard />} />
                <Route path="/app/forecast" element={<ForecastRoute />} />
                <Route path="/app/report" element={<ReportPollution />} />
                <Route path="/app/report/mine" element={<MyReports />} />
                <Route path="/app/sos" element={<Sos />} />
                <Route element={<ProtectedRoute adminOnly />}>
                  <Route path="/app/admin/complaints" element={<ReportsManagement />} />
                </Route>
              </Route>
            </Route>

            <Route path="/" element={<RootRedirect />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  )
}
