import { NavLink } from 'react-router-dom';
import { Compass, MapPinned, Upload, Settings, Layers3, Shield, AlertCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import {OfflineStatus,InstallAppButton} from '../pwa/OfflineStatus';

const links = [
  { to: '/', label: 'Explore', icon: Compass },
  { to: '/locations', label: 'Locations', icon: MapPinned },
  { to: '/upload', label: 'Blueprint studio', icon: Upload },
  { to: '/report', label: 'Report issue', icon: AlertCircle },
  { to: '/admin', label: 'Admin dashboard', icon: Shield },
  { to: '/settings', label: 'Settings', icon: Settings },
];
export function AppShell({ children }: { children: ReactNode }) {
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><Layers3 size={21}/></span><span>NAV<span className="brand-accent">igate</span><small>UNIVERSAL WAYFINDING</small></span></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{links.map(({to,label,icon:Icon}) => <NavLink key={to} to={to} end={to==='/'} className={({isActive})=>isActive?'nav-link active':'nav-link'}><Icon size={18}/>{label}</NavLink>)}</nav>
      <div className="sidebar-bottom"><span className="status-dot"/> Spatial platform <span className="version">v0.1</span></div>
      <OfflineStatus/><InstallAppButton/>
    </aside>
    <main className="main-content">{children}</main>
  </div>;
}
