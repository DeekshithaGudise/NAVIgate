import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { UploadPage } from './pages/UploadPage';
import { LocationsPage } from './pages/LocationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { IssueReportPage } from './pages/IssueReportPage';

export default function App() {
  return <AppShell><Routes>
    <Route path="/" element={<DashboardPage />} />
    <Route path="/navigate" element={<DashboardPage />} />
    <Route path="/admin" element={<AdminDashboardPage />} />
    <Route path="/report" element={<IssueReportPage />} />
    <Route path="/upload" element={<UploadPage />} />
    <Route path="/locations" element={<LocationsPage />} />
    <Route path="/settings" element={<SettingsPage />} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></AppShell>;
}
