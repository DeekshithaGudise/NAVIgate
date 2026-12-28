import {lazy,Suspense} from 'react';
import {Navigate,Route,Routes} from 'react-router-dom';
import {AppShell} from './components/layout/AppShell';
const DashboardPage=lazy(()=>import('./pages/DashboardPage').then(m=>({default:m.DashboardPage})));
const UploadPage=lazy(()=>import('./pages/UploadPage').then(m=>({default:m.UploadPage})));
const LocationsPage=lazy(()=>import('./pages/LocationsPage').then(m=>({default:m.LocationsPage})));
const SettingsPage=lazy(()=>import('./pages/SettingsPage').then(m=>({default:m.SettingsPage})));
const AdminDashboardPage=lazy(()=>import('./pages/AdminDashboardPage').then(m=>({default:m.AdminDashboardPage})));
const IssueReportPage=lazy(()=>import('./pages/IssueReportPage').then(m=>({default:m.IssueReportPage})));
export default function App(){return <AppShell><Suspense fallback={<div className="page"><p className="muted">Loading NAVigate workspace…</p></div>}><Routes>
<Route path="/" element={<DashboardPage/>}/><Route path="/navigate" element={<DashboardPage/>}/><Route path="/admin" element={<AdminDashboardPage/>}/><Route path="/report" element={<IssueReportPage/>}/><Route path="/upload" element={<UploadPage/>}/><Route path="/locations" element={<LocationsPage/>}/><Route path="/settings" element={<SettingsPage/>}/><Route path="*" element={<Navigate to="/" replace/>}/>
</Routes></Suspense></AppShell>;}
