import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  User,
  MapPin,
  FileText,
  Wallet,
  Settings,
  LogOut,
  Plus,
  Trash2,
  CheckCircle2,
  Eye,
  Star,
  RefreshCw,
  Bell,
  Shield,
  Globe,
  Gift
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLocation as useAppLocation } from '../context/LocationContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { userApi } from '../services/api/user.api';
import { notificationApi } from '../services/api/notification.api';
import { prescriptionService } from '../services/prescriptionService';
import Button from '../components/common/Button';
import Modal from '../components/common/Modal';

export const ProfilePage = () => {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'profile';
  const navigate = useNavigate();
  const { user, updateUserProfile, logout } = useAuth();
  const { addToast } = useToast();
  const { isBengali, setLanguage } = useLanguage();

  const [activeTab, setActiveTab] = useState(initialTab);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Profile Form State
  const [name, setName] = useState(user?.fullName || user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [bloodGroup, setBloodGroup] = useState(user?.patientProfile?.bloodGroup || '');
  const [gender, setGender] = useState((user?.patientProfile?.gender || '').toUpperCase());
  const [dateOfBirth, setDateOfBirth] = useState(
    user?.patientProfile?.dateOfBirth ? String(user.patientProfile.dateOfBirth).slice(0, 10) : ''
  );
  const [allergies, setAllergies] = useState(user?.allergies || '');
  const [medicalNotes, setMedicalNotes] = useState(user?.medicalNotes || '');

  const { locations: serviceLocations = [], selectedLocation: activeServiceLocation } = useAppLocation() || {};

  // Saved Addresses State
  const [addresses, setAddresses] = useState([]);
  const [isAddressesLoading, setIsAddressesLoading] = useState(false);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [newTag, setNewTag] = useState('Home');
  const [newRecipient, setNewRecipient] = useState(user?.fullName || user?.name || '');
  const [newPhone, setNewPhone] = useState(user?.phone || '');
  const [newLine1, setNewLine1] = useState('');
  const [newLandmark, setNewLandmark] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newState, setNewState] = useState('');
  const [newPincode, setNewPincode] = useState('');
  const [newIsDefault, setNewIsDefault] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [isSavingAddress, setIsSavingAddress] = useState(false);

  // Notification Preferences State
  const [notifPreferences, setNotifPreferences] = useState(null);
  const [isNotifLoading, setIsNotifLoading] = useState(false);

  // Prescriptions State
  const prescriptions = prescriptionService.getUserPrescriptions();
  const [previewPrescription, setPreviewPrescription] = useState(null);

  // Sync profile values when auth user changes
  useEffect(() => {
    // Edit korar somoy form er lekha jeno mushe na jay, tai shudhu view mode e sync
    if (user && !isEditing) {
      const pp = user.patientProfile || {};
      const dob = pp.dateOfBirth ?? user.dateOfBirth;
      setName(user.fullName || user.name || '');
      setEmail(user.email || '');
      setPhone(user.phone || '');
      setBloodGroup(pp.bloodGroup ?? user.bloodGroup ?? '');
      setGender(String(pp.gender ?? user.gender ?? '').toUpperCase());
      setDateOfBirth(dob ? String(dob).slice(0, 10) : '');
      setAllergies(pp.allergies ?? user.allergies ?? '');
      setMedicalNotes(pp.medicalNotes ?? user.medicalNotes ?? '');
    }
  }, [user, isEditing]);

  // Load Addresses from Backend
  const loadAddresses = async () => {
    setIsAddressesLoading(true);
    try {
      const data = await userApi.getAddresses();
      setAddresses(Array.isArray(data) ? data : []);
    } catch (err) {
      addToast(err.message || 'Failed to load saved addresses', 'error');
    } finally {
      setIsAddressesLoading(false);
    }
  };

  // Load Notification Preferences
  const loadNotificationPreferences = async () => {
    setIsNotifLoading(true);
    try {
      const data = await notificationApi.getPreferences();
      setNotifPreferences(data);
    } catch {
      // Graceful fallback if no preferences set yet
    } finally {
      setIsNotifLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'addresses') {
      loadAddresses();
    } else if (activeTab === 'settings') {
      loadNotificationPreferences();
    }
  }, [activeTab]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await updateUserProfile({
        name,
        fullName: name,
        email,
        gender: gender ? gender.toUpperCase() : null,
        dateOfBirth: dateOfBirth ? dateOfBirth : null,
        bloodGroup: bloodGroup || null,
        allergies: allergies || null,
        medicalNotes: medicalNotes || null,
      });
      setIsEditing(false);
      addToast('Profile updated and persisted to backend successfully!', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to update profile', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const openAddAddressModal = () => {
    setEditingAddressId(null);
    setNewTag('Home');
    setNewRecipient(user?.fullName || user?.name || '');
    setNewPhone(user?.phone || '');
    setNewLine1('');
    setNewLandmark('');
    setNewCity(activeServiceLocation?.city || '');
    setNewState(activeServiceLocation?.state || '');
    setNewPincode(activeServiceLocation?.pincode || '');
    setNewIsDefault(false);
    setIsAddressModalOpen(true);
  };

  const openEditAddressModal = (addr) => {
    setEditingAddressId(addr.id);
    setNewTag(addr.label || 'Home');
    setNewRecipient(addr.fullName || '');
    setNewPhone(addr.phone || '');
    setNewLine1(addr.line1 || '');
    setNewLandmark(addr.landmark || '');
    setNewCity(addr.city || '');
    setNewState(addr.state || '');
    setNewPincode(addr.pincode || '');
    setNewIsDefault(Boolean(addr.isDefault));
    setIsAddressModalOpen(true);
  };

  const handleSaveAddress = async (e) => {
    e.preventDefault();
    if (isSavingAddress) return;

    const contactPhone = (newPhone || user?.phone || '').trim().replace(/[^0-9]/g, '');
    if (!newLine1.trim() || !newCity.trim() || !newState.trim()) {
      addToast('Please fill street address, city and state.', 'warning');
      return;
    }
    if (!/^\d{6}$/.test(newPincode.trim())) {
      addToast('Pincode must be exactly 6 digits.', 'warning');
      return;
    }
    if (contactPhone.length !== 10) {
      addToast('Please enter a 10-digit phone number.', 'warning');
      return;
    }

    const payload = {
      label: newTag,
      fullName: (newRecipient || user?.fullName || 'Patient').trim(),
      phone: contactPhone,
      line1: newLine1.trim(),
      landmark: newLandmark.trim() || undefined,
      city: newCity.trim(),
      state: newState.trim(),
      pincode: newPincode.trim(),
      isDefault: newIsDefault,
    };

    setIsSavingAddress(true);
    try {
      if (editingAddressId) {
        await userApi.updateAddress(editingAddressId, payload);
        addToast('Address updated!', 'success');
      } else {
        await userApi.addAddress(payload);
        addToast('Address added to your account!', 'success');
      }
      setIsAddressModalOpen(false);
      setEditingAddressId(null);
      await loadAddresses();
    } catch (err) {
      addToast(err.message || 'Failed to save address', 'error');
    } finally {
      setIsSavingAddress(false);
    }
  };

  const handleSetDefaultAddress = async (id) => {
    try {
      await userApi.updateAddress(id, { isDefault: true });
      addToast('Default delivery address updated!', 'success');
      loadAddresses();
    } catch (err) {
      addToast(err.message || 'Failed to set default address', 'error');
    }
  };

  const handleDeleteAddress = async (id) => {
    if (!window.confirm('Delete this address?')) return;
    try {
      await userApi.deleteAddress(id);
      addToast('Address removed.', 'info');
      loadAddresses();
    } catch (err) {
      addToast(err.message || 'Failed to remove address', 'error');
    }
  };

  const handleTogglePushNotifications = async (enabled) => {
    try {
      const updated = await notificationApi.updatePreferences({
        globalSettings: {
          pushEnabled: enabled,
        },
      });
      setNotifPreferences(updated);
      addToast(enabled ? 'Push notifications enabled.' : 'Push notifications silenced.', 'success');
    } catch (err) {
      addToast(err.message || 'Failed to update notification preferences', 'error');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const tabs = [
    { id: 'profile', label: 'Personal Info', icon: User },
    { id: 'addresses', label: 'Saved Addresses', icon: MapPin },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fade-in">
      {/* Profile Header Card */}
      <div className="bg-surface-pure rounded-3xl p-6 sm:p-8 border border-brandBorder-subtle shadow-subtle flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4 sm:gap-6">
          <img
            src={user?.avatar || "/avatars/patient.png"}
            alt={user?.name}
            className="w-20 h-20 rounded-full object-cover border-4 border-forest-600 shadow-card"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-forest-800">
                {user?.fullName || user?.name || 'Patient'}
              </h1>
              <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                {user?.role || 'PATIENT'}
              </span>
            </div>
            <p className="text-xs text-brandText-secondary mt-0.5">{user?.email || 'No email registered'}</p>
            <p className="text-xs text-forest-600 font-semibold mt-0.5 font-mono">
              Phone: {user?.phone} • Blood Group: <span className="font-bold text-forest-800">{user?.patientProfile?.bloodGroup || user?.bloodGroup || '—'}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setActiveTab('profile');
              setIsEditing(true);
            }}
          >
            Edit Profile
          </Button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs sm:text-sm border border-rose-200/80 transition-colors active:scale-95"
            title="Logout"
          >
            <LogOut className="w-4 h-4" />
            <span>{isBengali ? 'লগআউট' : 'Logout'}</span>
          </button>
        </div>
      </div>

      {/* Super Admin Workspace Quick Action Banner */}
      {user?.role === 'SUPER_ADMIN' && (
        <div className="p-4 sm:p-5 rounded-3xl bg-forest-900 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-card border border-forest-800">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center flex-shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold font-heading">
                Super Admin Operations Console
              </h2>
              <p className="text-xs text-forest-200">
                You have platform super admin privileges. Access live order dispatch, entity management, inventory, and finance.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/admin')}
            className="text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-forest-950 py-2.5 px-4 shadow-sm whitespace-nowrap"
          >
            Go to Admin Dashboard &rarr;
          </Button>
        </div>
      )}

      {/* Main Grid: Tabs on Left, Content on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Navigation Sidebar: Horizontal swipeable tabs on mobile, vertical sidebar on desktop */}
        <div className="lg:col-span-4 bg-surface-pure rounded-3xl p-1.5 sm:p-4 border border-brandBorder-subtle shadow-subtle grid grid-cols-3 gap-1.5 lg:flex lg:flex-col">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setIsEditing(false);
                }}
                className={`min-w-0 px-1.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl text-center lg:text-left text-[11px] sm:text-sm leading-tight font-bold flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-1 lg:gap-2.5 transition-all lg:w-full ${
                  isCurrent
                    ? 'bg-forest-600 text-white shadow-sm'
                    : 'text-brandText-secondary hover:bg-forest-50 hover:text-forest-700 bg-surface-warm lg:bg-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 flex-shrink-0 ${isCurrent ? 'text-white' : 'text-forest-600'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Pane */}
        <div className="lg:col-span-8 bg-surface-pure rounded-3xl p-6 sm:p-8 border border-brandBorder-subtle shadow-subtle min-h-[400px]">
          {/* TAB 1: Personal Info */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-brandBorder-subtle pb-4">
                <div>
                  <h3 className="font-heading font-bold text-lg text-forest-800">Personal Information</h3>
                  <p className="text-xs text-brandText-secondary">
                    Profile synchronized with backend `/api/v1/users/profile`
                  </p>
                </div>
                {!isEditing && (
                  <Button variant="secondary" size="sm" onClick={() => setIsEditing(true)}>
                    Edit Details
                  </Button>
                )}
              </div>

              {isEditing ? (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">Email Address</label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">Phone Number (Login identifier)</label>
                      <input
                        type="tel"
                        disabled
                        value={phone}
                        className="w-full px-3.5 py-2.5 text-xs bg-slate-100 border border-brandBorder-subtle rounded-xl font-mono text-slate-600 cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">Blood Group</label>
                      <select
                        value={bloodGroup}
                        onChange={(e) => setBloodGroup(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      >
                        <option value="">Not set</option>
                        {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                          <option key={bg} value={bg}>{bg}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">Gender</label>
                      <select
                        name="gender"
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-brandBorder-subtle text-sm bg-white"
                      >
                        <option value="">Select Gender</option>
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">Date of Birth</label>
                      <input
                        type="date"
                        name="dateOfBirth"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-brandBorder-subtle text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">Allergies (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. Penicillin, Sulfa"
                        value={allergies}
                        onChange={(e) => setAllergies(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">Medical Notes (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. Diabetic, Hypertension"
                        value={medicalNotes}
                        onChange={(e) => setMedicalNotes(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                  </div>

                  <div className="flex gap-3 pt-3">
                    <Button type="button" variant="outline" size="sm" onClick={() => setIsEditing(false)}>
                      Cancel
                    </Button>
                    <Button variant="primary" size="sm" type="submit" isLoading={isSaving}>
                      Save Changes
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
                    <p className="text-brandText-secondary">Full Name</p>
                    <p className="font-bold text-forest-800 text-sm mt-0.5">{user?.fullName || user?.name || 'Patient'}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
                    <p className="text-brandText-secondary">Email Address</p>
                    <p className="font-bold text-forest-800 text-sm mt-0.5">{user?.email || 'None'}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
                    <p className="text-brandText-secondary">Phone Number</p>
                    <p className="font-bold text-forest-800 text-sm mt-0.5 font-mono">{user?.phone || 'Not provided'}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
                    <p className="text-brandText-secondary">Blood Group</p>
                    <p className="font-bold text-forest-800 text-sm mt-0.5">{user?.patientProfile?.bloodGroup || user?.bloodGroup || '—'}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
                    <p className="text-brandText-secondary">Gender</p>
                    <p className="font-bold text-forest-800 text-sm mt-0.5">{user?.patientProfile?.gender || user?.gender || '—'}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
                    <p className="text-brandText-secondary">Date of Birth</p>
                    <p className="font-bold text-forest-800 text-sm mt-0.5">
                      {(user?.patientProfile?.dateOfBirth || user?.dateOfBirth)
                        ? String(user?.patientProfile?.dateOfBirth || user?.dateOfBirth).slice(0, 10)
                        : '—'}
                    </p>
                  </div>
                  {user?.allergies && (
                    <div className="p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
                      <p className="text-brandText-secondary">Allergies</p>
                      <p className="font-bold text-forest-800 text-sm mt-0.5">{user.allergies}</p>
                    </div>
                  )}
                  {user?.medicalNotes && (
                    <div className="p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
                      <p className="text-brandText-secondary">Medical Notes</p>
                      <p className="font-bold text-forest-800 text-sm mt-0.5">{user.medicalNotes}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Saved Addresses */}
          {activeTab === 'addresses' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-brandBorder-subtle pb-4">
                <div>
                  <h3 className="font-heading font-bold text-lg text-forest-800">Delivery Addresses</h3>
                  <p className="text-xs text-brandText-secondary">
                    Managed via backend `/api/v1/users/addresses`
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={loadAddresses} leftIcon={RefreshCw}>
                    Refresh
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={Plus}
                    onClick={openAddAddressModal}
                  >
                    Add Address
                  </Button>
                </div>
              </div>

              {isAddressesLoading ? (
                <div className="py-12 text-center text-xs text-brandText-secondary">Loading addresses...</div>
              ) : addresses.length === 0 ? (
                <div className="py-12 text-center text-xs text-brandText-secondary">
                  No saved delivery addresses found. Click "Add Address" to add your home or office address.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className={`p-5 rounded-2xl border bg-surface-warm space-y-3 relative ${
                        addr.isDefault ? 'border-forest-600 ring-1 ring-forest-600/30' : 'border-brandBorder-subtle'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-forest-100 text-forest-800">
                            {addr.label || 'Address'}
                          </span>
                          {addr.isDefault && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-forest-600 text-white flex items-center gap-1">
                              <Star className="w-3 h-3 fill-white" />
                              Default
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditAddressModal(addr)}
                            className="text-[11px] font-semibold text-forest-700 hover:underline px-2 py-0.5"
                          >
                            Edit
                          </button>
                          {!addr.isDefault && (
                            <button
                              type="button"
                              onClick={() => handleSetDefaultAddress(addr.id)}
                              className="text-[11px] font-semibold text-forest-700 hover:underline px-2 py-0.5"
                            >
                              Set Default
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteAddress(addr.id)}
                            className="text-slate-400 hover:text-rose-600 transition-colors p-1"
                            title="Delete address"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <p className="text-xs font-bold text-forest-800">{addr.fullName}</p>
                      <p className="text-xs text-brandText-secondary leading-relaxed">
                        {addr.line1}{addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} - {addr.pincode}
                      </p>
                      <p className="text-[11px] text-brandText-muted font-mono">{addr.phone}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: Settings */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <div className="border-b border-brandBorder-subtle pb-4">
                <h3 className="font-heading font-bold text-lg text-forest-800">Account Preferences</h3>
                <p className="text-xs text-brandText-secondary">
                  Manage platform language and notification preferences
                </p>
              </div>

              {/* Language Switcher Card */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-forest-100 text-forest-700 flex items-center justify-center shrink-0">
                    <Globe className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-forest-800 text-xs sm:text-sm">Platform Language / ভাষা</p>
                    <p className="text-brandText-secondary text-[11px] mt-0.5">
                      Switch between English and বাংলা across the web interface
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 bg-surface-pure p-1 rounded-xl border border-brandBorder-subtle self-start sm:self-auto shadow-2xs">
                  <button
                    type="button"
                    onClick={() => {
                      setLanguage('en');
                      addToast('Language set to English', 'success');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      !isBengali
                        ? 'bg-forest-800 text-white shadow-xs'
                        : 'text-brandText-secondary hover:text-forest-900'
                    }`}
                  >
                    English (EN)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLanguage('bn');
                      addToast('ভাষা পরিবর্তন করা হয়েছে বাংলায়', 'success');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      isBengali
                        ? 'bg-forest-800 text-white shadow-xs'
                        : 'text-brandText-secondary hover:text-forest-900'
                    }`}
                  >
                    বাংলা (BN)
                  </button>
                </div>
              </div>

              {/* Push Notifications Card */}
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between p-4 rounded-2xl bg-surface-warm border border-brandBorder-subtle">
                  <div>
                    <p className="font-bold text-forest-800">Push Notifications</p>
                    <p className="text-brandText-secondary mt-0.5">
                      Receive live updates on chamber tokens and delivery arrivals
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notifPreferences?.globalSettings?.pushEnabled ?? true}
                    onChange={(e) => handleTogglePushNotifications(e.target.checked)}
                    className="h-4 w-4 text-forest-600 rounded"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add Address Modal */}
      <Modal
        isOpen={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
        title={editingAddressId ? 'Edit Delivery Address' : 'Add New Delivery Address'}
        subtitle="Save home, office, or family address into backend profile"
      >
        <form onSubmit={handleSaveAddress} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-brandText-main mb-1">Address Label</label>
            <div className="grid grid-cols-3 gap-2">
              {['Home', 'Office', 'Parents'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNewTag(t)}
                  className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                    newTag === t ? 'border-forest-600 bg-forest-100 text-forest-800' : 'border-brandBorder-subtle bg-surface-pure text-brandText-secondary'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-brandText-main mb-1">Recipient Name</label>
            <input
              type="text"
              required
              value={newRecipient}
              onChange={(e) => setNewRecipient(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-brandText-main mb-1">Contact Phone</label>
            <input
              type="tel"
              required
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-brandText-main mb-1">Street Address Line 1</label>
            <textarea
              required
              rows={2}
              placeholder="Flat, Road, Area..."
              value={newLine1}
              onChange={(e) => setNewLine1(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-brandText-main mb-1">Landmark (Optional)</label>
            <input
              type="text"
              placeholder="e.g. Near Hospital, Temple, Bus Stand"
              value={newLandmark}
              onChange={(e) => setNewLandmark(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-brandText-main mb-1">Select Service Location *</label>
            <select
              required
              value={
                serviceLocations.find(
                  (l) => l.city === newCity && l.pincode === newPincode
                )?.id || ''
              }
              onChange={(e) => {
                const chosen = serviceLocations.find((l) => String(l.id) === String(e.target.value));
                if (!chosen) return;
                setNewCity(chosen.city || '');
                setNewState(chosen.state || '');
                setNewPincode(chosen.pincode || '');
              }}
              className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl font-medium"
            >
              <option value="">-- Choose available service area --</option>
              {serviceLocations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.label || `${loc.area ? loc.area + ', ' : ''}${loc.city}`} ({loc.pincode})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-brandText-main mb-1">City / District</label>
              <input
                type="text"
                required
                readOnly
                value={newCity}
                placeholder="Auto-filled"
                className="w-full px-3 py-2 text-xs bg-forest-50/60 border border-brandBorder-subtle rounded-xl text-brandText-secondary cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brandText-main mb-1">State</label>
              <input
                type="text"
                required
                readOnly
                value={newState}
                placeholder="Auto-filled"
                className="w-full px-3 py-2 text-xs bg-forest-50/60 border border-brandBorder-subtle rounded-xl text-brandText-secondary cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-brandText-main mb-1">Pincode</label>
              <input
                type="text"
                required
                readOnly
                value={newPincode}
                placeholder="Auto-filled"
                className="w-full px-3 py-2 text-xs bg-forest-50/60 border border-brandBorder-subtle rounded-xl font-mono text-brandText-secondary cursor-not-allowed"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={newIsDefault}
              onChange={(e) => setNewIsDefault(e.target.checked)}
              className="h-4 w-4 text-forest-600 rounded"
            />
            <span className="text-xs text-brandText-main font-medium">Set as default delivery address</span>
          </label>

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" size="md" onClick={() => setIsAddressModalOpen(false)} className="flex-1">
              Cancel
            </Button>
            <Button variant="primary" size="md" type="submit" isLoading={isSavingAddress} className="flex-1">
              {editingAddressId ? 'Update Address' : 'Save Address'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Prescription Preview Modal */}
      {previewPrescription && (
        <Modal
          isOpen={Boolean(previewPrescription)}
          onClose={() => setPreviewPrescription(null)}
          title={previewPrescription.fileName}
          subtitle={`Reference: ${previewPrescription.id}`}
          maxWidth="max-w-2xl"
        >
          <div className="p-4 bg-slate-900/5 rounded-2xl flex items-center justify-center min-h-[300px]">
            <img
              src={previewPrescription.previewUrl}
              alt="Prescription document"
              className="max-h-[450px] object-contain rounded-xl"
            />
          </div>
        </Modal>
      )}
    </div>
  );
};

export default ProfilePage;
