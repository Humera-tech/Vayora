import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import ThemeProvider from './context/ThemeProvider'
import AuthProvider from './context/AuthProvider'
import AuthLayout from './components/auth/AuthLayout'
import ProtectedRoute, { GuestRoute } from './components/ProtectedRoute'
import TitleManager from './components/TitleManager'
import Landing from './pages/public/Landing'
import NotFound from './pages/public/NotFound'
import Login from './pages/public/Login'
import Signup from './pages/public/Signup'
import ForgotPassword from './pages/public/ForgotPassword'
import ResetPassword from './pages/public/ResetPassword'
import AppLayout from './components/layout/AppLayout'
import Dashboard from './pages/app/Dashboard'
import Sos from './pages/app/Sos'
import MapView from './pages/app/MapView'
import Alerts from './pages/app/Alerts'
import TrustMeter from './pages/app/TrustMeter'
import Forecast from './pages/app/Forecast'
import ReportPollution from './pages/app/ReportPollution'
import MyReports from './pages/app/MyReports'
import ReportsManagement from './pages/admin/ReportsManagement'
import GrapCountdown from './pages/admin/GrapCountdown'
import Hotspots from './pages/admin/Hotspots'
import PlanDay from './pages/app/PlanDay'
import SaferRoute from './pages/app/SaferRoute'
import Exposure from './pages/app/Exposure'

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
          <TitleManager />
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
                <Route path="/app/map" element={<MapView />} />
                <Route path="/app/plan" element={<PlanDay />} />
                <Route path="/app/route" element={<SaferRoute />} />
                <Route path="/app/alerts" element={<Alerts />} />
                <Route path="/app/exposure" element={<Exposure />} />
                <Route path="/app/trust" element={<TrustMeter />} />
                <Route path="/app/report" element={<ReportPollution />} />
                <Route path="/app/report/mine" element={<MyReports />} />
                <Route path="/app/sos" element={<Sos />} />
                <Route element={<ProtectedRoute adminOnly />}>
                  <Route path="/app/admin/complaints" element={<ReportsManagement />} />
                  <Route path="/app/admin/grap" element={<GrapCountdown />} />
                  <Route path="/app/admin/hotspots" element={<Hotspots />} />
                </Route>
              </Route>
            </Route>

            {/* Public landing: signed-in users see it too, with "Open dashboard". */}
            <Route path="/" element={<Landing />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  )
}
