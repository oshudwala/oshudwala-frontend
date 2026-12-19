import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from '../components/layout/MainLayout';
import WorkspaceLayout from '../components/workspace/WorkspaceLayout';
import ProtectedRoute from '../components/common/ProtectedRoute';

// Patient Facing Pages
import HomePage from '../pages/HomePage';
const FeaturedClinicsPage = lazy(() => import('../pages/FeaturedClinicsPage'));
const AllPharmaciesPage = lazy(() => import('../pages/AllPharmaciesPage'));
const FeaturedPharmaciesPage = lazy(() => import('../pages/FeaturedPharmaciesPage'));
const PharmacyDetailPage = lazy(() => import('../pages/PharmacyDetailPage'));
const FeaturedDoctorsPage = lazy(() => import('../pages/FeaturedDoctorsPage'));
const AppointmentsPage = lazy(() => import('../pages/AppointmentsPage'));
const DoctorDetailPage = lazy(() => import('../pages/DoctorDetailPage'));
const ClinicDetailPage = lazy(() => import('../pages/ClinicDetailPage'));
const BookAppointmentPage = lazy(() => import('../pages/BookAppointmentPage'));
const ShopPage = lazy(() => import('../pages/ShopPage'));
const ProductDetailPage = lazy(() => import('../pages/ProductDetailPage'));
const CartPage = lazy(() => import('../pages/CartPage'));
const CheckoutPage = lazy(() => import('../pages/CheckoutPage'));
const OrdersPage = lazy(() => import('../pages/OrdersPage'));
const RefersPage = lazy(() => import('../pages/RefersPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const LoginPage = lazy(() => import('../pages/LoginPage'));
const RegisterPage = lazy(() => import('../pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('../pages/ForgotPasswordPage'));
const PrivacyPolicyPage = lazy(() => import('../pages/PrivacyPolicyPage'));
const HelpCenterPage = lazy(() => import('../pages/HelpCenterPage'));
const FaqPage = lazy(() => import('../pages/FaqPage'));
const TermsConditionsPage = lazy(() => import('../pages/TermsConditionsPage'));
const AccountDeletionPage = lazy(() => import('../pages/AccountDeletionPage'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));

// Super Admin Workspace Pages
const AdminDashboard = lazy(() => import('../pages/admin/AdminDashboard'));
const AdminOrdersPage = lazy(() => import('../pages/admin/AdminOrdersPage'));
const AdminPrescriptionsPage = lazy(() => import('../pages/admin/AdminPrescriptionsPage'));
const AdminEntitiesPage = lazy(() => import('../pages/admin/AdminEntitiesPage'));
const AdminProductsPage = lazy(() => import('../pages/admin/AdminProductsPage'));
const AdminFinancePage = lazy(() => import('../pages/admin/AdminFinancePage'));
const AdminAppointmentsPage = lazy(() => import('../pages/admin/AdminAppointmentsPage'));
const AdminHomepageControlsPage = lazy(() => import('../pages/admin/AdminHomepageControlsPage'));
const AdminBookingRulesPage = lazy(() => import('../pages/admin/AdminBookingRulesPage'));
const AdminAssignDoctorsPage = lazy(() => import('../pages/admin/AdminAssignDoctorsPage'));
const AdminAnnouncementsPage = lazy(() => import('../pages/admin/AdminAnnouncementsPage'));

// Doctor Workspace Pages
const DoctorOverview = lazy(() => import('../pages/doctor/DoctorOverview'));
const DoctorQueuePage = lazy(() => import('../pages/doctor/DoctorQueuePage'));
const DoctorAppointmentsPage = lazy(() => import('../pages/doctor/DoctorAppointmentsPage'));
const DoctorPatientsPage = lazy(() => import('../pages/doctor/DoctorPatientsPage'));
const DoctorSchedulePage = lazy(() => import('../pages/doctor/DoctorSchedulePage'));
const DoctorClinicsPage = lazy(() => import('../pages/doctor/DoctorClinicsPage'));

// Pharmacy Workspace Pages
const PharmacyOverview = lazy(() => import('../pages/pharmacy/PharmacyOverview'));
const PrescriptionReviewPage = lazy(() => import('../pages/pharmacy/PrescriptionReviewPage'));
const PharmacyOrdersPage = lazy(() => import('../pages/pharmacy/PharmacyOrdersPage'));
const QRPickupVerificationPage = lazy(() => import('../pages/pharmacy/QRPickupVerificationPage'));
const PharmacyInventoryPage = lazy(() => import('../pages/pharmacy/PharmacyInventoryPage'));
const PharmacyWalletPage = lazy(() => import('../pages/pharmacy/PharmacyWalletPage'));

// Rider Workspace Pages
const RiderDashboardPage = lazy(() => import('../pages/rider/RiderDashboardPage'));
const RiderDeliveriesPage = lazy(() => import('../pages/rider/RiderDeliveriesPage'));
const RiderProfilePage = lazy(() => import('../pages/rider/RiderProfilePage'));
const RiderHistoryPage = lazy(() => import('../pages/rider/RiderHistoryPage'));
const RiderCashPage = lazy(() => import('../pages/rider/RiderCashPage'));
const RiderEarningsPage = lazy(() => import('../pages/rider/RiderEarningsPage'));

// Receptionist Workspace Pages
const ReceptionistOverview = lazy(() => import('../pages/receptionist/ReceptionistOverview'));
const ReceptionistQueuePage = lazy(() => import('../pages/receptionist/ReceptionistQueuePage'));
const ClinicReceptionistsPage = lazy(() => import('../pages/receptionist/ClinicReceptionistsPage'));
const PatientRegistrationPage = lazy(() => import('../pages/receptionist/PatientRegistrationPage'));
const ReceptionistAppointmentsPage = lazy(() => import('../pages/receptionist/ReceptionistAppointmentsPage'));
const ReceptionistDoctorsPage = lazy(() => import('../pages/receptionist/ReceptionistDoctorsPage'));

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
        <Route path="assign-doctors" element={<ReceptionistDoctorsPage initialTab="assign" />} />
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
