import React, { useState, useRef, useEffect } from 'react';
import { NavLink, Link, useLocation as useRouterLocation, useNavigate } from 'react-router-dom';
import { MapPin, ChevronDown, Bell, LayoutDashboard, Globe } from 'lucide-react';
import { useLocation } from '../../context/LocationContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import NotificationsDropdown from '../common/NotificationsDropdown';
import AnnouncementsDropdown from '../common/AnnouncementsDropdown';
import UserMenuDropdown from '../common/UserMenuDropdown';
import LocationModal from './LocationModal';
import Button from '../common/Button';
import { notificationApi } from '../../services/api/notification.api';

export const Header = () => {
  const routerLocation = useRouterLocation();
  const navigate = useNavigate();
  const headerRef = useRef(null);
  const { selectedLocation, setIsLocationModalOpen, refreshLocations } = useLocation();
  const { user, isAuthenticated, isPatient, getRoleDefaultPath } = useAuth();
  const { setLanguage, t, isBengali } = useLanguage();

  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Sync exact header height to CSS variable for flush sticky positioning below Header on mobile
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;

    const updateHeight = () => {
      document.documentElement.style.setProperty('--header-height', `${el.offsetHeight}px`);
    };

    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, []);

  // Fetch initial unread count for current logged-in patient/user
  useEffect(() => {
    if (user && isAuthenticated) {
      notificationApi.getUnreadCount(user).then((count) => {
        setUnreadCount(count);
      }).catch(() => {});
    }

    const handleCountUpdate = (e) => {
      if (typeof e.detail?.count === 'number') {
        setUnreadCount(e.detail.count);
      }
    };

    window.addEventListener('oshud_unread_count_updated', handleCountUpdate);
    return () => window.removeEventListener('oshud_unread_count_updated', handleCountUpdate);
  }, [user, isAuthenticated]);

  const navLinks = [
    { name: t('nav_home', 'Home'), path: '/' },
    { name: t('nav_appointments', 'Appointments'), path: '/appointments' },
    { name: t('nav_shop', 'Shop'), path: '/shop' },
    { name: t('nav_orders', 'Orders'), path: '/orders' },
    ...((isPatient || user?.role === 'PATIENT') ? [{ name: t('nav_refers', 'Refers'), path: '/refers' }] : []),
  ];

  return (
    <>
      <header
        ref={headerRef}
        className="sticky top-0 z-40 bg-surface-pure/95 backdrop-blur-md border-b border-brandBorder-subtle shadow-subtle transition-all"
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between min-h-[64px] sm:h-20 py-2 sm:py-0">
            {/* Left: Brand Logo & Location (Stacked on Mobile, Side-by-Side on Desktop) */}
            <div className="flex flex-col sm:flex-row sm:items-center items-start gap-1 sm:gap-6">
              <Link to="/" className="flex items-center">
                <img
                  src="/logo-light.png"
                  alt="Oshud Wala Logo"
                  className="h-7 sm:h-10 w-auto object-contain"
                />
              </Link>

              {/* Location Selector Pill: Below logo on mobile, side-by-side on desktop */}
              <button
                type="button"
                onClick={() => {
                  if (typeof refreshLocations === 'function') refreshLocations();
                  setIsLocationModalOpen(true);
                }}
                className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-0.5 sm:py-1.5 rounded-full bg-forest-50/90 hover:bg-forest-100 text-forest-800 text-[10px] sm:text-xs font-semibold transition-all border border-forest-100/90 max-w-[145px] sm:max-w-[180px] shadow-2xs"
                title="Change delivery location"
              >
                <MapPin className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-forest-600 flex-shrink-0" />
                <span className="truncate">{selectedLocation?.label || 'Select Location'}</span>
                <ChevronDown className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-forest-600 flex-shrink-0" />
              </button>
            </div>

            {/* Center: Desktop Navigation Bar */}
            <nav className="hidden lg:flex items-center gap-8">
              {navLinks.map((link) => {
                const isActive =
                  link.path === '/'
                    ? routerLocation.pathname === '/'
                    : routerLocation.pathname.startsWith(link.path);

                return (
                  <NavLink
                    key={link.name}
                    to={link.path}
                    className={`relative py-2 text-sm font-semibold transition-colors ${
                      isActive
                        ? 'text-forest-700 font-bold'
                        : 'text-brandText-secondary hover:text-forest-700'
                    }`}
                  >
                    {link.name}
                    {isActive && (
                      <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-forest-600 rounded-full animate-fade-in" />
                    )}
                  </NavLink>
                );
              })}
            </nav>

            {/* Right: Actions (Announcements, Notification, Desktop Cart, Profile/Auth) */}
            <div className="flex items-center gap-1.5 sm:gap-3">
              {/* Platform Announcements Button */}
              <AnnouncementsDropdown
                isOpen={isAnnouncementOpen}
                onToggle={() => {
                  setIsAnnouncementOpen((prev) => !prev);
                  setIsNotifOpen(false);
                  setIsUserMenuOpen(false);
                }}
                onClose={() => setIsAnnouncementOpen(false)}                
              />

              {/* Notification Bell (Only visible when logged in) */}
              {isAuthenticated && (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setIsNotifOpen((prev) => !prev);
                      setIsAnnouncementOpen(false);
                      setIsUserMenuOpen(false);
                    }}
                    className="w-[40px] h-[40px] flex items-center justify-center lg:w-auto lg:h-auto lg:p-2.5 rounded-full bg-forest-50/70 lg:bg-transparent border border-forest-100 lg:border-0 hover:bg-forest-100 lg:hover:bg-forest-50 text-forest-700 lg:text-brandText-secondary hover:text-forest-800 lg:hover:text-forest-700 transition-colors relative"
                    aria-label="View notifications"
                  >
                    <Bell className="w-5 h-5" />
                    {unreadCount > 0 ? (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[12px] h-[12px] px-1 bg-rose-500 text-white text-[10px] font-extrabold rounded-full flex items-center justify-center ring-1.5 ring-white shadow-2xs animate-pulse">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    ) : null}
                  </button>
                  <NotificationsDropdown
                    isOpen={isNotifOpen}
                    onClose={() => setIsNotifOpen(false)}
                    onUnreadCountChange={setUnreadCount}
                  />
                </div>
              )}

              {/* Conditional Auth: Profile Avatar if logged in, Login/Register buttons if not */}
              {isAuthenticated ? (
                <div className="flex items-center gap-1.5 sm:gap-2.5">
                  {/* Explicit Role-Based Workspace Entry Point */}
                  {!isPatient && (
                    <Link
                      to={getRoleDefaultPath(user?.role)}
                      className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest-800 hover:bg-forest-900 text-white text-xs font-bold transition-all shadow-sm hover:scale-[1.02]"
                      title="Open your role workspace dashboard"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5 text-emerald-300" />
                      <span>{t('go_to_dashboard', 'Go to Dashboard')}</span>
                    </Link>
                  )}

                  {/* Profile Pill / User Menu Dropdown */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen((prev) => !prev);
                        setIsNotifOpen(false);
                        setIsAnnouncementOpen(false);
                      }}
                      className="flex items-center gap-1.5 sm:gap-2 p-1 pl-1.5 pr-2 rounded-full hover:bg-forest-50 border border-brandBorder-subtle transition-all bg-surface-pure shadow-2xs hover:shadow-xs group"
                      aria-label="User account"
                      title="My Profile & Settings"
                    >
                      <img
                        src={user?.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200"}
                        alt={user?.name || "User Profile"}
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-cover border border-forest-600 shadow-2xs group-hover:scale-105 transition-transform"
                      />
                      <span className="hidden sm:inline text-xs font-bold text-forest-900 max-w-[105px] truncate">
                        {user?.fullName?.split(' ')[0] || user?.name?.split(' ')[0] || (isBengali ? 'প্রোফাইল' : 'Profile')}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 text-forest-600 transition-transform group-hover:translate-y-0.5" />
                    </button>
                    <UserMenuDropdown
                      isOpen={isUserMenuOpen}
                      onClose={() => setIsUserMenuOpen(false)}
                    />
                  </div>
                </div>
              ) : (
                /* Language toggle (mobile when logged out) + Login and Register Buttons */
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setLanguage(isBengali ? 'en' : 'bn')}
                    className="lg:hidden inline-flex items-center gap-1 px-2 py-1 rounded-full bg-forest-50 border border-forest-200 text-forest-800 text-[10px] font-bold hover:bg-forest-100 transition-colors"
                    title="Switch Language / ভাষা পরিবর্তন করুন"
                    aria-label="Switch Language"
                  >
                    <Globe className="w-3 h-3 text-forest-600" />
                    <span>{isBengali ? 'EN' : 'বাং'}</span>
                  </button>
                  <Link
                    to="/login"
                    className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-forest-700 hover:text-forest-900 transition-colors rounded-full hover:bg-forest-50"
                  >
                    {t('sign_in', 'Sign In')}
                  </Link>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => navigate('/register')}
                    className="hidden sm:inline-flex text-xs py-2 px-4 shadow-sm"
                  >
                    {t('register', 'Register')}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Location Selector Modal */}
      <LocationModal />
    </>
  );
};

export default Header;
