import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { LocationProvider } from './context/LocationContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './context/ToastContext';
import { LanguageProvider } from './context/LanguageContext';
import AppRoutes from './routes/AppRoutes';
import ErrorBoundary from './components/common/ErrorBoundary';
import ScrollToTop from './components/ScrollToTop';
import NotificationPermissionBanner from './components/common/NotificationPermissionBanner';
import AppDownloadBanner from './components/common/AppDownloadBanner';
import NotificationBootstrap from './components/NotificationBootstrap';

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
      <AuthProvider>
        <LocationProvider>
          <LanguageProvider>
            <CartProvider>
              <ToastProvider>
                <NotificationBootstrap />
                <ScrollToTop />
                <AppRoutes />
                <NotificationPermissionBanner />
                <AppDownloadBanner />
              </ToastProvider>
            </CartProvider>
          </LanguageProvider>
        </LocationProvider>
      </AuthProvider>
    </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
