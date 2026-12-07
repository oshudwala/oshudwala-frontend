import React, { useState, Suspense } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import WorkspaceSidebar from './WorkspaceSidebar';
import WorkspaceHeader from './WorkspaceHeader';
import { useAuth } from '../../context/AuthContext';
import ErrorBoundary from '../common/ErrorBoundary';

export const WorkspaceLayout = ({ roleTitle }) => {
  const location = useLocation();
  const { user } = useAuth();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);

  const defaultRoleTitle = () => {
    const rawRole = typeof user?.role === 'object' ? (user?.role?.name || user?.role?.role) : user?.role;
    const role = String(rawRole || '').trim().toUpperCase();
    switch (role) {
      case 'SUPER_ADMIN':
      case 'ADMIN':
        return 'Super Admin Console';
      case 'DOCTOR':
        return 'Doctor Clinical Workspace';
      case 'PHARMACY':
      case 'PHARMACIST':
        return 'Pharmacy Operations';
      case 'RIDER':
        return 'Rider Delivery Desk';
      case 'CLINIC':
      case 'RECEPTIONIST':
        return 'Clinic Operations Desk';
      default:
        return 'Workspace OS';
    }
  };

  return (
    <div className="min-h-screen bg-surface-bg flex text-brandText-main selection:bg-forest-100 selection:text-forest-800">
      {/* Role Sidebar */}
      <WorkspaceSidebar
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
        isMobileOpen={isMobileOpen}
        onCloseMobile={() => setIsMobileOpen(false)}
      />

      {/* Main Workspace Stage */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <WorkspaceHeader
          roleTitle={roleTitle || defaultRoleTitle()}
          onToggleSidebar={() => {
            // On desktop toggle collapse, on mobile toggle drawer
            if (window.innerWidth < 1024) {
              setIsMobileOpen((prev) => !prev);
            } else {
              setIsCollapsed((prev) => !prev);
            }
          }}
          isSidebarCollapsed={isCollapsed}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          <ErrorBoundary key={location.pathname}>
            <Suspense
              fallback={
                <div className="min-h-[50vh] flex items-center justify-center">
                  <div className="w-8 h-8 rounded-full border-4 border-forest-200 border-t-forest-700 animate-spin" />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
};

export default WorkspaceLayout;
