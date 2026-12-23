import React, { Suspense, lazy } from 'react';

const safeLazy = (importer) =>
  lazy(async () => {
    try {
      const mod = await importer();
      if (mod && mod.default) return mod;
      throw new Error('ChunkLoadError: missing default export');
    } catch (firstErr) {
      // Retry once after brief delay in case of transient network hiccup
      await new Promise((r) => setTimeout(r, 350));
      try {
        const retryMod = await importer();
        if (retryMod && retryMod.default) return retryMod;
      } catch {}

      const key = 'ow_lazy_reload_ts';
      const last = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - last > 15000) {
        sessionStorage.setItem(key, String(Date.now()));
        window.location.reload();
        return new Promise(() => {});
      }
      throw firstErr;
    }
  });
import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from '../components/layout/MainLayout';
import WorkspaceLayout from '../components/workspace/WorkspaceLayout';
import ProtectedRoute from '../components/common/ProtectedRoute';

// Patient Facing Pages
import HomePage from '../pages/HomePage';
// Silently warm up main patient route chunks & public data during browser idle time
// so clicking Shop / Doctors / Pharmacies / Clinics / Cart opens instantly (<100ms).
let __owPrefetchDone = false;
const scheduleAppPrefetch = () => {
  if (__owPrefetchDone || typeof window === 'undefined') return;
  __owPrefetchDone = true;

  const runPrefetch = () => {
    // 1. Preload popular JS route chunks
    const chunkImporters = [
      () => import('../pages/ShopPage'),
      () => import('../pages/FeaturedDoctorsPage'),
      () => import('../pages/AllPharmaciesPage'),
      () => import('../pages/FeaturedClinicsPage'),
      () => import('../pages/CartPage'),
      () => import('../pages/OrdersPage'),
      () => import('../pages/AppointmentsPage'),
      () => import('../pages/CheckoutPage'),
      () => import('../pages/BookAppointmentPage'),
    ];
    chunkImporters.forEach((load) => {
      try { load().catch(() => {}); } catch {}
    });

    // 1b. Warm logged-in user's orders silently in background so clicking Orders is instant
    try {
      const token = localStorage.getItem('oshud_access_token') || localStorage.getItem('oshud_token');
      const rawUser = localStorage.getItem('oshud_user');
      if (token && rawUser) {
        const u = JSON.parse(rawUser);
        const role = String(u?.role?.name || u?.role || '').toUpperCase();
        if (role === 'PATIENT') {
          import('../services/orderService').then((m) => m.orderService?.getUserOrders()).catch(() => {});
        } else if (role === 'PHARMACY' || role === 'SUPER_ADMIN' || role === 'RECEPTIONIST') {
          import('../services/api/order.api').then((m) => m.orderApi?.getPharmacyOrders()).catch(() => {});
        }
      }
    } catch {}

    // 2. Warm Shop products, categories, doctors & pharmacies into memory cache
    Promise.allSettled([
      import('../services/productService').then((m) => m.productService?.getProducts({ category: 'all' })),
      import('../services/api/category.api').then((m) =>
        Promise.allSettled([m.categoryApi?.getCategories(), m.categoryApi?.getCategoryItems()])
      ),
      import('../services/api/client').then((m) =>
        Promise.allSettled([
          m.apiClient?.get('/doctors'),
          m.apiClient?.get('/pharmacies'),
          m.apiClient?.get('/locations'),
        ])
      ),
    ]).catch(() => {});
  };

  setTimeout(() => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(runPrefetch, { timeout: 2000 });
    } else {
      runPrefetch();
    }
  }, 800);
};
scheduleAppPrefetch();

const FeaturedClinicsPage = safeLazy(() => import('../pages/FeaturedClinicsPage'));
const AllPharmaciesPage = safeLazy(() => import('../pages/AllPharmaciesPage'));
const FeaturedPharmaciesPage = safeLazy(() => import('../pages/FeaturedPharmaciesPage'));
const PharmacyDetailPage = safeLazy(() => import('../pages/PharmacyDetailPage'));
const FeaturedDoctorsPage = safeLazy(() => import('../pages/FeaturedDoctorsPage'));
const AppointmentsPage = safeLazy(() => import('../pages/AppointmentsPage'));
const DoctorDetailPage = safeLazy(() => import('../pages/DoctorDetailPage'));
const ClinicDetailPage = safeLazy(() => import('../pages/ClinicDetailPage'));
const BookAppointmentPage = safeLazy(() => import('../pages/BookAppointmentPage'));
const ShopPage = safeLazy(() => import('../pages/ShopPage'));
const ProductDetailPage = safeLazy(() => import('../pages/ProductDetailPage'));
const CartPage = safeLazy(() => import('../pages/CartPage'));
const CheckoutPage = safeLazy(() => import('../pages/CheckoutPage'));
const OrdersPage = safeLazy(() => import('../pages/OrdersPage'));
const RefersPage = safeLazy(() => import('../pages/RefersPage'));
const ProfilePage = safeLazy(() => import('../pages/ProfilePage'));
const LoginPage = safeLazy(() => import('../pages/LoginPage'));
const RegisterPage = safeLazy(() => import('../pages/RegisterPage'));
const ForgotPasswordPage = safeLazy(() => import('../pages/ForgotPasswordPage'));
const PrivacyPolicyPage = safeLazy(() => import('../pages/PrivacyPolicyPage'));
const HelpCenterPage = safeLazy(() => import('../pages/HelpCenterPage'));
const FaqPage = safeLazy(() => import('../pages/FaqPage'));
const TermsConditionsPage = safeLazy(() => import('../pages/TermsConditionsPage'));
const AccountDeletionPage = safeLazy(() => import('../pages/AccountDeletionPage'));
const NotFoundPage = safeLazy(() => import('../pages/NotFoundPage'));

// Super Admin Workspace Pages
const AdminDashboard = safeLazy(() => import('../pages/admin/AdminDashboard'));
const AdminOrdersPage = safeLazy(() => import('../pages/admin/AdminOrdersPage'));
const AdminPrescriptionsPage = safeLazy(() => import('../pages/admin/AdminPrescriptionsPage'));
const AdminEntitiesPage = safeLazy(() => import('../pages/admin/AdminEntitiesPage'));
const AdminProductsPage = safeLazy(() => import('../pages/admin/AdminProductsPage'));
const AdminFinancePage = safeLazy(() => import('../pages/admin/AdminFinancePage'));
const AdminAppointmentsPage = safeLazy(() => import('../pages/admin/AdminAppointmentsPage'));
const AdminHomepageControlsPage = safeLazy(() => import('../pages/admin/AdminHomepageControlsPage'));
const AdminBookingRulesPage = safeLazy(() => import('../pages/admin/AdminBookingRulesPage'));
const AdminAssignDoctorsPage = safeLazy(() => import('../pages/admin/AdminAssignDoctorsPage'));
const AdminAnnouncementsPage = safeLazy(() => import('../pages/admin/AdminAnnouncementsPage'));

// Doctor Workspace Pages
const DoctorOverview = safeLazy(() => import('../pages/doctor/DoctorOverview'));
const DoctorQueuePage = safeLazy(() => import('../pages/doctor/DoctorQueuePage'));
const DoctorAppointmentsPage = safeLazy(() => import('../pages/doctor/DoctorAppointmentsPage'));
const DoctorPatientsPage = safeLazy(() => import('../pages/doctor/DoctorPatientsPage'));
const DoctorSchedulePage = safeLazy(() => import('../pages/doctor/DoctorSchedulePage'));
const DoctorClinicsPage = safeLazy(() => import('../pages/doctor/DoctorClinicsPage'));

// Pharmacy Workspace Pages
const PharmacyOverview = safeLazy(() => import('../pages/pharmacy/PharmacyOverview'));
const PrescriptionReviewPage = safeLazy(() => import('../pages/pharmacy/PrescriptionReviewPage'));
const PharmacyOrdersPage = safeLazy(() => import('../pages/pharmacy/PharmacyOrdersPage'));
const QRPickupVerificationPage = safeLazy(() => import('../pages/pharmacy/QRPickupVerificationPage'));
const PharmacyInventoryPage = safeLazy(() => import('../pages/pharmacy/PharmacyInventoryPage'));
const PharmacyWalletPage = safeLazy(() => import('../pages/pharmacy/PharmacyWalletPage'));

// Rider Workspace Pages
const RiderDashboardPage = safeLazy(() => import('../pages/rider/RiderDashboardPage'));
const RiderDeliveriesPage = safeLazy(() => import('../pages/rider/RiderDeliveriesPage'));
const RiderProfilePage = safeLazy(() => import('../pages/rider/RiderProfilePage'));
const RiderHistoryPage = safeLazy(() => import('../pages/rider/RiderHistoryPage'));
const RiderCashPage = safeLazy(() => import('../pages/rider/RiderCashPage'));
const RiderEarningsPage = safeLazy(() => import('../pages/rider/RiderEarningsPage'));

// Receptionist Workspace Pages
const ReceptionistOverview = safeLazy(() => import('../pages/receptionist/ReceptionistOverview'));
const ReceptionistQueuePage = safeLazy(() => import('../pages/receptionist/ReceptionistQueuePage'));
const ClinicReceptionistsPage = safeLazy(() => import('../pages/receptionist/ClinicReceptionistsPage'));
const PatientRegistrationPage = safeLazy(() => import('../pages/receptionist/PatientRegistrationPage'));
const ReceptionistAppointmentsPage = safeLazy(() => import('../pages/receptionist/ReceptionistAppointmentsPage'));
const ReceptionistDoctorsPage = safeLazy(() => import('../pages/receptionist/ReceptionistDoctorsPage'));

export const AppRoutes = () => {
  return (
    <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center"><div className="w-8 h-8 rounded-full border-4 border-forest-200 border-t-forest-700 animate-spin" /></div>}>
      <Routes>
      {/* 1. Patient Experience & Public Store Routes */}
      <Route path="/" element={<MainLayout />}>
        <Route index element={<HomePage />} />
        <Route path="featured-clinics" element={<FeaturedClinicsPage />} />
        <Route path="featured-pharmacies" element={<FeaturedPharmaciesPage />} />
        <Route path="pharmacies" element={<AllPharmaciesPage />} />
        <Route path="pharmacies/:id" element={<PharmacyDetailPage />} />
        <Route path="featured-doctors" element={<FeaturedDoctorsPage />} />
        <Route path="appointments" element={<AppointmentsPage />} />
        <Route path="appointments/doctors" element={<AppointmentsPage defaultTab="find" />} />
        <Route path="appointments/clinics" element={<AppointmentsPage defaultTab="clinics" />} />
        <Route path="appointments/my-appointments" element={<AppointmentsPage defaultTab="my-appointments" />} />
        <Route path="doctors/:id" element={<DoctorDetailPage />} />
        <Route path="doctor/:id" element={<DoctorDetailPage />} />
        <Route path="clinics/:id" element={<ClinicDetailPage />} />
        <Route path="clinic/:id" element={<ClinicDetailPage />} />
        <Route path="appointments/book" element={<ProtectedRoute><BookAppointmentPage /></ProtectedRoute>} />
        <Route path="book-appointment" element={<ProtectedRoute><BookAppointmentPage /></ProtectedRoute>} />
        <Route path="shop" element={<ShopPage />} />
        <Route path="product/:id" element={<ProductDetailPage />} />
        <Route path="cart" element={<CartPage />} />
        <Route
          path="refers"
          element={
            <ProtectedRoute allowedRoles={['PATIENT']}>
              <RefersPage />
            </ProtectedRoute>
          }
        />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="forgot-password" element={<ForgotPasswordPage />} />
        <Route path="help" element={<HelpCenterPage />} />
        <Route path="help-center" element={<HelpCenterPage />} />
        <Route path="faq" element={<FaqPage />} />
        <Route path="privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="privacy" element={<PrivacyPolicyPage />} />
        <Route path="terms-conditions" element={<TermsConditionsPage />} />
        <Route path="terms" element={<TermsConditionsPage />} />
        <Route path="account-deletion" element={<AccountDeletionPage />} />
        <Route path="delete-account" element={<AccountDeletionPage />} />
        <Route path="data-erasure" element={<AccountDeletionPage />} />

        {/* Protected Patient Routes */}
        <Route
          path="checkout"
          element={
            <ProtectedRoute allowedRoles={['PATIENT', 'SUPER_ADMIN']}>
              <CheckoutPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="orders"
          element={
            <ProtectedRoute allowedRoles={['PATIENT', 'SUPER_ADMIN']}>
              <OrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* 2. Super Admin Workspace */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'ADMIN']}>
            <WorkspaceLayout roleTitle="Super Admin Console" />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="analytics" element={<AdminDashboard />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="prescriptions" element={<AdminPrescriptionsPage />} />
        <Route path="appointments" element={<AdminAppointmentsPage />} />

        {/* Dedicated Staff & Entity Management Pages & Tabs */}
        <Route path="staff" element={<AdminEntitiesPage initialTab="clinics" />} />
        <Route path="staff-management" element={<AdminEntitiesPage initialTab="clinics" />} />
        <Route path="clinics" element={<AdminEntitiesPage initialTab="clinics" />} />
        <Route path="doctors" element={<AdminEntitiesPage initialTab="doctors" />} />
        <Route path="pharmacies" element={<AdminEntitiesPage initialTab="pharmacies" />} />
        <Route path="riders" element={<AdminEntitiesPage initialTab="riders" />} />
        <Route path="users" element={<AdminEntitiesPage initialTab="users" />} />
        <Route path="locations" element={<AdminEntitiesPage initialTab="locations" />} />

        {/* Platform Controls */}
        <Route path="assign-doctors" element={<AdminAssignDoctorsPage />} />
        <Route path="homepage-controls" element={<AdminHomepageControlsPage />} />
        <Route path="booking-rules" element={<AdminBookingRulesPage />} />
        <Route path="announcements" element={<AdminAnnouncementsPage />} />

        {/* Commerce & Stock: Only Inventory */}
        <Route path="inventory" element={<AdminProductsPage />} />
        <Route path="products" element={<Navigate to="/admin/inventory" replace />} />

        {/* Finance: Settlements & Wallet */}
        <Route path="finance" element={<AdminFinancePage />} />
      </Route>

      {/* 3. Doctor Workspace */}
      <Route
        path="/doctor"
        element={
          <ProtectedRoute allowedRoles={['DOCTOR', 'SUPER_ADMIN']}>
            <WorkspaceLayout roleTitle="Doctor Clinical Workspace" />
          </ProtectedRoute>
        }
      >
        <Route index element={<DoctorOverview />} />
        <Route path="queue" element={<DoctorQueuePage />} />
        <Route path="appointments" element={<DoctorAppointmentsPage />} />
        <Route path="patients" element={<DoctorPatientsPage />} />
        <Route path="schedule" element={<Navigate to="/doctor/clinics" replace />} />
        <Route path="clinics" element={<DoctorClinicsPage />} />
      </Route>

      {/* 4. Pharmacist / Pharmacy Workspace */}
      <Route
        path="/pharmacy"
        element={
          <ProtectedRoute allowedRoles={['PHARMACY', 'PHARMACIST', 'CLINIC', 'SUPER_ADMIN']} requiredAccess="PHARMACY">
            <WorkspaceLayout roleTitle="Pharmacy Operations Desk" />
          </ProtectedRoute>
        }
      >
        <Route index element={<PharmacyOverview />} />
        <Route path="prescriptions" element={<PrescriptionReviewPage />} />
        <Route path="orders" element={<PharmacyOrdersPage />} />
        <Route path="pickup" element={<QRPickupVerificationPage />} />
        <Route path="inventory" element={<PharmacyInventoryPage />} />
        <Route path="wallet" element={<PharmacyWalletPage />} />
      </Route>

      {/* 5. Rider Workspace */}
      <Route
        path="/rider"
        element={
          <ProtectedRoute allowedRoles={['RIDER', 'SUPER_ADMIN']}>
            <WorkspaceLayout roleTitle="Rider Delivery Desk" />
          </ProtectedRoute>
        }
      >
        <Route index element={<RiderDashboardPage />} />
        <Route path="deliveries" element={<RiderDeliveriesPage />} />
        <Route path="profile" element={<RiderProfilePage />} />
        <Route path="history" element={<RiderHistoryPage />} />
        <Route path="cash" element={<RiderCashPage />} />
        <Route path="earnings" element={<RiderEarningsPage />} />
      </Route>

      {/* 6. Clinic Operations Desk Workspace */}
      <Route
        path="/clinic"
        element={
          <ProtectedRoute allowedRoles={['CLINIC', 'RECEPTIONIST', 'PHARMACY', 'SUPER_ADMIN']} requiredAccess="CLINIC">
            <WorkspaceLayout roleTitle="Clinic Operations Desk" />
          </ProtectedRoute>
        }
      >
        <Route index element={<ReceptionistOverview />} />
        <Route path="queue" element={<ReceptionistQueuePage />} />
        <Route path="receptionists" element={<ClinicReceptionistsPage />} />
        <Route path="registration" element={<PatientRegistrationPage />} />
        <Route path="appointments" element={<ReceptionistAppointmentsPage />} />
        <Route path="doctors" element={<ReceptionistDoctorsPage />} />
        <Route path="manage-doctors" element={<ReceptionistDoctorsPage initialTab="manage" />} />
        <Route path="assign-doctors" element={<Navigate to="/clinic/doctors" replace />} />
      </Route>

      {/* Backward-compatibility: Receptionist paths redirect to /clinic */}
      <Route path="/receptionist" element={<Navigate to="/clinic" replace />} />
      <Route path="/receptionist/*" element={<Navigate to="/clinic" replace />} />

      {/* 404 Fallback */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  );
};

export default AppRoutes;
