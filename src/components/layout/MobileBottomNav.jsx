import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Home, Calendar, Store, Package, Gift } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

export const MobileBottomNav = () => {
  const routerLocation = useLocation();
  const { user, isPatient } = useAuth();
  const { t } = useLanguage();

  const showRefers = isPatient || user?.role === 'PATIENT';

  const tabs = [
    {
      name: t('nav_home', 'Home'),
      path: '/',
      icon: Home,
      match: (pathname) => pathname === '/',
    },
    {
      name: t('nav_appointments', 'Appointments'),
      path: '/appointments',
      icon: Calendar,
      match: (pathname) =>
        pathname.startsWith('/appointments') ||
        pathname.startsWith('/doctors') ||
        pathname.startsWith('/doctor/') ||
        pathname.startsWith('/clinics') ||
        pathname.startsWith('/clinic/') ||
        pathname.startsWith('/book-appointment'),
    },
    {
      name: t('nav_shop', 'Shop'),
      path: '/shop',
      icon: Store,
      match: (pathname) => pathname.startsWith('/shop') || pathname.startsWith('/product'),
    },
    {
      name: t('nav_orders', 'Orders'),
      path: '/orders',
      icon: Package,
      match: (pathname) => pathname.startsWith('/orders'),
    },
    ...(showRefers
      ? [
          {
            name: t('nav_refers', 'Refers'),
            path: '/refers',
            icon: Gift,
            match: (pathname) => pathname.startsWith('/refers'),
          },
        ]
      : []),
  ];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed inset-x-3 z-40 lg:hidden"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 14px)' }}
    >
      <div className="bg-surface-pure/95 backdrop-blur-md border border-forest-200/90 rounded-2xl shadow-floating px-1.5 py-1.5 ring-1 ring-forest-900/5">
        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.match(routerLocation.pathname);

            return (
              <NavLink
                key={tab.path}
                to={tab.path}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-all duration-200 ${
                  isActive
                    ? 'bg-forest-700 text-white shadow-sm'
                    : 'text-brandText-secondary hover:text-forest-800 hover:bg-forest-50'
                }`}
              >
                <Icon
                  className={`w-4 h-4 mb-0.5 transition-transform ${
                    isActive ? 'text-emerald-300 scale-105' : ''
                  }`}
                />
                <span className="text-[10px] font-bold tracking-tight truncate max-w-full leading-tight">
                  {tab.name}
                </span>
              </NavLink>
            );
          })}
        </div>
      </div>
    </nav>
  );
};

export default MobileBottomNav;
