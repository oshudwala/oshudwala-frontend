import { resolveImageUrl, handleImageError } from '../../utils/imageUrl';
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Stethoscope,
  Building2,
  Activity,
  Bike,
  Users,
  Plus,
  Trash2,
  Mail,
  Lock,
  Phone,
  User,
  MapPin,
  FileText,
  Star,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Shield,
  Search,
  Filter,
  RefreshCw,
  X,
  Edit3,
  Camera,
  Image as ImageIcon,
  Sparkles,
  Clock,
  Calendar,
  Check,
  Power,
  ToggleLeft,
  ToggleRight,
  Sliders
} from 'lucide-react';
import DataTable from '../../components/workspace/DataTable';
import StatusBadge from '../../components/workspace/StatusBadge';
import Button from '../../components/common/Button';
import { useToast } from '../../context/ToastContext';
import adminApi from '../../services/api/admin.api';
import accountRegistry from '../../services/api/accountRegistry';
import ImageDropzone from '../../components/common/ImageDropzone';
import MultiSpecializationSelect, { extractSpecializationNames } from '../../components/common/MultiSpecializationSelect';
import { pharmacyApi } from '../../services/api/pharmacy.api';



export const AdminEntitiesPage = ({ initialTab = 'clinics' }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { addToast } = useToast();

  // Tab: 'clinics' | 'doctors' | 'pharmacies' | 'riders' | 'users' | 'locations'
  const [activeTab, setActiveTab] = useState(initialTab === 'receptionists' ? 'clinics' : initialTab);

  // Data states - load cached entities if fresh, else start clean with loader
  const hasCache = adminApi.hasCachedEntities();
  const cached = adminApi.getCachedEntities();
  const [clinics, setClinics] = useState(cached?.clinics || []);
  const [doctors, setDoctors] = useState(cached?.doctors || []);
  const [pharmacies, setPharmacies] = useState(cached?.pharmacies || []);
  const [riders, setRiders] = useState(cached?.riders || []);
  const [receptionists, setReceptionists] = useState(cached?.receptionists || []);
  const [users, setUsers] = useState(cached?.users || []);
  const [locations, setLocations] = useState(cached?.locations || []);
  const [specializations, setSpecializations] = useState([]);
  const [customSpecialization, setCustomSpecialization] = useState('');
  const [editCustomSpecialization, setEditCustomSpecialization] = useState('');
  const [isLoading, setIsLoading] = useState(!hasCache);
  const [isSyncing, setIsSyncing] = useState(false);
  const [togglingStatusId, setTogglingStatusId] = useState(null);
  const [togglingFeaturedId, setTogglingFeaturedId] = useState(null);
  const [togglingPrimaryId, setTogglingPrimaryId] = useState(null);

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState(null);
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [confirmStaffPassword, setConfirmStaffPassword] = useState('');
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  const handleOpenPasswordModal = (row, tabType) => {
    const entityMap = {
      clinics: { entityType: 'clinic', roleLabel: 'Clinic Staff' },
      doctors: { entityType: 'doctor', roleLabel: 'Doctor' },
      pharmacies: { entityType: 'pharmacy', roleLabel: 'Pharmacy Staff' },
      riders: { entityType: 'rider', roleLabel: 'Delivery Rider' },
      users: {
        entityType: 'user',
        roleLabel: String(row.role?.name || row.role || 'User').replace('_', ' '),
      },
    };
    const meta = entityMap[tabType] || { entityType: 'user', roleLabel: 'Staff' };
    const targetId =
      row.userId ||
      row.ownerUserId ||
      row.owner?.id ||
      row.manager?.id ||
      row.user?.id ||
      row.id;
    const phone =
      row.phone ||
      row.owner?.phone ||
      row.manager?.phone ||
      row.user?.phone ||
      '';
    const email =
      row.email ||
      row.owner?.email ||
      row.manager?.email ||
      row.user?.email ||
      '';
    const name = row.fullName || row.name || row.user?.fullName || 'Staff Account';

    setPasswordTarget({
      targetId,
      name,
      phone,
      email,
      entityType: meta.entityType,
      roleLabel: meta.roleLabel,
    });
    setNewStaffPassword('');
    setConfirmStaffPassword('');
    setShowStaffPassword(false);
  };

  const handleSubmitStaffPassword = async (e) => {
    e.preventDefault();
    if (!passwordTarget) return;
    if (!newStaffPassword || newStaffPassword.length < 6) {
      addToast('Password must be at least 6 characters long.', 'warning');
      return;
    }
    if (newStaffPassword !== confirmStaffPassword) {
      addToast('Passwords do not match.', 'warning');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      await adminApi.resetStaffPassword(passwordTarget.targetId, newStaffPassword, {
        entityType: passwordTarget.entityType,
        phone: passwordTarget.phone,
        email: passwordTarget.email,
      });
      addToast(`Password updated for ${passwordTarget.name}.`, 'success');
      setPasswordTarget(null);
      setNewStaffPassword('');
      setConfirmStaffPassword('');
    } catch (err) {
      addToast(err.message || 'Failed to update password', 'error');
    } finally {
      setIsUpdatingPassword(false);
    }
  };
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isAddLocationModalOpen, setIsAddLocationModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState(null);
  const [itemToDelete, setItemToDelete] = useState(null);
  const [itemToEdit, setItemToEdit] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Form inputs for Add Location
  const [locationFormData, setLocationFormData] = useState({
    city: '',
    area: '',
    state: '',
    pincode: '',
  });

  // Form inputs for Add Entity
  const [formData, setFormData] = useState({
    // Common
    fullName: '',
    name: '',
    email: '',
    password: '',
    phone: '',
    address: '',
    locationId: '',
    city: 'Durgapur',
    state: 'WB',
    pincode: '713216',
    imageUrl: '',
    isFeatured: false,
    hasClinicService: true,
    hasMedicineService: false,
    // Doctor specific
    registrationNumber: '',
    qualifications: '',
    experienceYears: '',
    specialization: 'General Physician',
    specializations: ['General Physician'],
    consultationFee: '',
    clinicName: '',
    // Pharmacy specific
    ownerName: '',
    licenseNumber: '',
    gstin: '',
    pharmacyCode: '',
    // Clinic specific
    managerName: '',
    chamberCount: '6 Chambers',
    // Rider specific
    vehicleType: 'Motorcycle',
    vehicleNumber: '',
    licenseNo: '',
  });

  // Form inputs for Edit Entity
  const [editFormData, setEditFormData] = useState({});

  // Form inputs for Assign Doctor to Clinic
  const [assignData, setAssignData] = useState({
    clinicId: '',
    doctorId: '',
    consultationFee: '500',
    chamberNo: 'Chamber 1',
    availableDays: [],
    timeSlot: '',
    maxPatients: '25',
  });

  // Sync tab with route if path or query param changes
  useEffect(() => {
    const searchTab = new URLSearchParams(location.search).get('tab');
    const path = location.pathname.split('/').pop();
    const validTabs = ['clinics', 'doctors', 'pharmacies', 'riders', 'users', 'locations'];
    if (searchTab === 'receptionists' || path === 'receptionists') {
      setActiveTab('clinics');
    } else if (validTabs.includes(searchTab)) {
      setActiveTab(searchTab);
    } else if (validTabs.includes(path)) {
      setActiveTab(path);
    } else if (initialTab && validTabs.includes(initialTab)) {
      setActiveTab(initialTab);
    } else {
      setActiveTab('clinics');
    }
  }, [location.pathname, location.search, initialTab]);

  // Flattened profiles for fast duplicate credentials checking
  const allExistingProfiles = useMemo(() => [
    ...doctors.map((d) => ({
      id: d.id,
      userId: d.userId,
      phone: d.phone || d.user?.phone,
      email: d.email || d.user?.email,
      name: d.fullName,
      role: 'Doctor',
    })),
    ...pharmacies.map((p) => ({
      id: p.id,
      userId: p.userId,
      phone: p.phone || p.owner?.phone,
      email: p.email || p.owner?.email,
      name: p.name,
      role: 'Pharmacy',
    })),
    ...clinics.map((c) => ({
      id: c.id,
      userId: c.userId,
      phone: c.phone || c.manager?.phone,
      email: c.email || c.manager?.email,
      name: c.name,
      role: 'Clinic',
    })),
    ...riders.map((r) => ({
      id: r.id,
      userId: r.userId,
      phone: r.phone || r.user?.phone,
      email: r.email || r.user?.email,
      name: r.fullName,
      role: 'Rider',
    })),
    ...users.map((u) => ({
      id: u.id,
      userId: u.id,
      phone: u.phone,
      email: u.email,
      name: u.fullName,
      role: 'User',
    })),
  ], [doctors, pharmacies, clinics, riders, users]);

  const normalizePhoneNumber = (p) => {
    if (!p) return '';
    const digits = String(p).replace(/[^0-9]/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
  };

  const checkCredentialConflict = (
    phone,
    email,
    excludeId = null,
    excludeUserId = null,
    origPhone = null,
    origEmail = null
  ) => {
    const normPhone = normalizePhoneNumber(phone);
    const normEmail = email && typeof email === 'string' && email.includes('@') ? email.trim().toLowerCase() : '';
    const normOrigPhone = normalizePhoneNumber(origPhone);
    const normOrigEmail = origEmail && typeof origEmail === 'string' && origEmail.includes('@') ? origEmail.trim().toLowerCase() : '';

    const isExcluded = (p) =>
      Boolean(
        (excludeId && (p.id === excludeId || p.userId === excludeId)) ||
        (excludeUserId && (p.id === excludeUserId || p.userId === excludeUserId)) ||
        (normOrigPhone && p.phone && normalizePhoneNumber(p.phone) === normOrigPhone) ||
        (normOrigEmail && p.email && p.email.trim().toLowerCase() === normOrigEmail)
      );

    // Only validate phone if provided and genuinely changed from original
    if (normPhone && normPhone.length === 10 && normPhone !== normOrigPhone) {
      const match = allExistingProfiles.find(
        (p) => !isExcluded(p) && p.phone && normalizePhoneNumber(p.phone) === normPhone
      );
      if (match) {
        return {
          type: 'phone',
          message: `Already used credentials. Mobile number is already assigned.`,
          role: match.role,
          name: match.name,
        };
      }
    }

    // Only validate email if provided and genuinely changed from original
    if (normEmail && normEmail !== normOrigEmail) {
      const match = allExistingProfiles.find(
        (p) => !isExcluded(p) && p.email && p.email.trim().toLowerCase() === normEmail
      );
      if (match) {
        return {
          type: 'email',
          message: `Already used credentials. Email address is already assigned.`,
          role: match.role,
          name: match.name,
        };
      }
    }

    return null;
  };

  // Real-time conflict detection for Add Modal
  const addEmailConflict = useMemo(() => {
    if (!formData.email || !formData.email.includes('@')) return null;
    const cleanEmail = formData.email.trim().toLowerCase();
    const match = allExistingProfiles.find((p) => p.email && p.email.trim().toLowerCase() === cleanEmail);
    return match ? `Already used credentials` : null;
  }, [formData.email, allExistingProfiles]);

  const addPhoneConflict = useMemo(() => {
    const cleanPhone = normalizePhoneNumber(formData.phone);
    if (cleanPhone.length < 10) return null;
    const match = allExistingProfiles.find((p) => p.phone && normalizePhoneNumber(p.phone) === cleanPhone);
    return match ? `Already used credentials` : null;
  }, [formData.phone, allExistingProfiles]);

  // Real-time conflict detection for Edit Modal
  const editEmailConflict = useMemo(() => {
    if (!editFormData.email || !editFormData.email.includes('@') || !itemToEdit) return null;
    const cleanEmail = editFormData.email.trim().toLowerCase();
    const origEmail = (itemToEdit.email || itemToEdit.user?.email || itemToEdit.owner?.email || '').trim().toLowerCase();
    // If the email was NOT changed on edit, it belongs to this account!
    if (cleanEmail === origEmail) return null;

    const origPhone = normalizePhoneNumber(itemToEdit.phone || itemToEdit.user?.phone || itemToEdit.owner?.phone);
    const origUserId = itemToEdit.userId || itemToEdit.user?.id || itemToEdit.ownerId || itemToEdit.owner?.id;
    const isCurrent = (p) =>
      Boolean(
        (itemToEdit.id && (p.id === itemToEdit.id || p.userId === itemToEdit.id)) ||
        (origUserId && (p.id === origUserId || p.userId === origUserId)) ||
        (origEmail && p.email && p.email.trim().toLowerCase() === origEmail) ||
        (origPhone && p.phone && normalizePhoneNumber(p.phone) === origPhone)
      );
    const match = allExistingProfiles.find((p) => !isCurrent(p) && p.email && p.email.trim().toLowerCase() === cleanEmail);
    return match ? `Already used credentials` : null;
  }, [editFormData.email, itemToEdit, allExistingProfiles]);

  const editPhoneConflict = useMemo(() => {
    if (!itemToEdit) return null;
    const cleanPhone = normalizePhoneNumber(editFormData.phone);
    if (cleanPhone.length < 10) return null;
    const origPhone = normalizePhoneNumber(itemToEdit.phone || itemToEdit.user?.phone || itemToEdit.owner?.phone);
    // If the phone was NOT changed on edit, it belongs to this account!
    if (cleanPhone === origPhone) return null;

    const origEmail = (itemToEdit.email || itemToEdit.user?.email || itemToEdit.owner?.email || '').trim().toLowerCase();
    const origUserId = itemToEdit.userId || itemToEdit.user?.id || itemToEdit.ownerId || itemToEdit.owner?.id;
    const isCurrent = (p) =>
      Boolean(
        (itemToEdit.id && (p.id === itemToEdit.id || p.userId === itemToEdit.id)) ||
        (origUserId && (p.id === origUserId || p.userId === origUserId)) ||
        (origPhone && p.phone && normalizePhoneNumber(p.phone) === origPhone) ||
        (origEmail && p.email && p.email.trim().toLowerCase() === origEmail)
      );
    const match = allExistingProfiles.find((p) => !isCurrent(p) && p.phone && normalizePhoneNumber(p.phone) === cleanPhone);
    return match ? `Already used credentials` : null;
  }, [editFormData.phone, itemToEdit, allExistingProfiles]);

  // Default specializations list for fallback
  const defaultSpecializations = useMemo(() => [
    'General Physician',
    'General Medicine',
    'Cardiologist',
    'Pediatrician',
    'Dermatologist',
    'Orthopedic',
    'Gynecologist',
    'ENT Specialist',
    'Neurologist',
    'Psychiatrist',
    'Ophthalmologist',
    'Gastroenterologist',
    'Pulmonologist',
    'Urologist',
  ], []);

  // Combined specializations from backend DB + standard defaults
  const allSpecializationsList = useMemo(() => {
    const names = new Set();
    const result = [];
    (specializations || []).forEach((s) => {
      const name = typeof s === 'string' ? s : s?.name;
      if (name && !names.has(name.toLowerCase())) {
        names.add(name.toLowerCase());
        result.push(typeof s === 'string' ? { id: s, name } : s);
      }
    });
    defaultSpecializations.forEach((name) => {
      if (!names.has(name.toLowerCase())) {
        names.add(name.toLowerCase());
        result.push({ id: name, name });
      }
    });
    return result;
  }, [specializations, defaultSpecializations]);

  // Load real data from backend
  const loadData = async (forceRefresh = false) => {
    if (forceRefresh || !adminApi.hasCachedEntities()) {
      setIsLoading(true);
    }
    setIsSyncing(true);
    try {
      const [res, settingsRes, specRes] = await Promise.all([
        adminApi.fetchAllEntities(forceRefresh),
        adminApi.getSettings(),
        adminApi.getSpecializations().catch(() => []),
      ]);

      // Read featured lists from settings if available
      const featuredDocs = settingsRes?.find?.((s) => s.key === 'featured_doctors')?.value || [];
      const featuredClins = settingsRes?.find?.((s) => s.key === 'featured_clinics')?.value || [];
      const featuredPharms = settingsRes?.find?.((s) => s.key === 'featured_pharmacies')?.value || [];

      setClinics(
        (res.clinics || []).map((c) => ({
          ...c,
          isFeatured: (Array.isArray(featuredClins) && featuredClins.includes(c.id)) || Boolean(c.isFeatured),
        }))
      );
      setDoctors(
        (res.doctors || []).map((d) => ({
          ...d,
          isFeatured: (Array.isArray(featuredDocs) && featuredDocs.includes(d.id)) || Boolean(d.isFeatured),
        }))
      );
      setPharmacies(
        (res.pharmacies || []).map((p) => ({
          ...p,
          isFeatured: (Array.isArray(featuredPharms) && featuredPharms.includes(p.id)) || Boolean(p.isFeatured),
        }))
      );
      setRiders(res.riders || []);
      setReceptionists(res.receptionists || []);
      setUsers(res.users || []);
      setLocations(res.locations || []);

      const specList = Array.isArray(specRes) ? specRes : (specRes?.data || []);
      setSpecializations(specList);
    } catch (err) {
      console.error('Error fetching admin entities:', err);
    } finally {
      setIsSyncing(false);
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setFormData((prev) => ({
      ...prev,
      hasClinicService: tab === 'clinics',
      hasMedicineService: tab === 'pharmacies',
      isFeatured: false,
    }));
    if (location.pathname.includes('/staff')) {
      navigate(`/admin/staff?tab=${tab}`);
    } else {
      navigate(`/admin/${tab}`);
    }
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  // Dropdown Location Select for Add Clinic / Pharmacy
  const handleLocationSelect = (e) => {
    const selectedId = e.target.value;
    const selectedLoc = locations.find((l) => l.id === selectedId);
    if (selectedLoc) {
      setFormData((prev) => ({
        ...prev,
        locationId: selectedLoc.id,
        city: selectedLoc.city || prev.city,
        state: selectedLoc.state || 'WB',
        pincode: selectedLoc.pincode || prev.pincode,
        address: prev.address || (selectedLoc.area ? `${selectedLoc.area}, ${selectedLoc.city}` : ''),
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        locationId: '',
      }));
    }
  };

  // Dropdown Location Select for Edit Clinic / Pharmacy
  const handleEditLocationSelect = (e) => {
    const selectedId = e.target.value;
    const selectedLoc = locations.find((l) => l.id === selectedId);
    if (selectedLoc) {
      setEditFormData((prev) => ({
        ...prev,
        locationId: selectedLoc.id,
        city: selectedLoc.city || prev.city,
        state: selectedLoc.state || 'WB',
        pincode: selectedLoc.pincode || prev.pincode,
        address: prev.address || (selectedLoc.area ? `${selectedLoc.area}, ${selectedLoc.city}` : ''),
      }));
    } else {
      setEditFormData((prev) => ({
        ...prev,
        locationId: '',
      }));
    }
  };

  // Create Location Handler (POST /locations)
  const handleLocationSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      if (editingLocation) {
        const updated = await adminApi.updateLocation(editingLocation.id, {
          city: locationFormData.city,
          area: locationFormData.area,
          state: locationFormData.state,
          pincode: locationFormData.pincode,
        });
        setLocations((prev) =>
          prev.map((l) => (l.id === editingLocation.id ? { ...l, ...updated } : l))
        );
        addToast(`Location "${updated.area || updated.city}, ${updated.city}" updated successfully!`, 'success');
      } else {
        const created = await adminApi.createLocation({
          city: locationFormData.city,
          area: locationFormData.area,
          state: locationFormData.state,
          pincode: locationFormData.pincode,
        });
        setLocations((prev) => [created, ...prev.filter((l) => l.id !== created.id)]);
        addToast(`Location "${created.area || created.city}, ${created.city}" created successfully!`, 'success');
      }

      setIsAddLocationModalOpen(false);
      setEditingLocation(null);
      setLocationFormData({
        city: '',
        area: '',
        state: '',
        pincode: '',
      });
      await loadData();
    } catch (err) {
      addToast(err.response?.data?.message || err.message || 'Failed to save location.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    const finalVal = type === 'checkbox' ? checked : value;
    setEditFormData((prev) => {
      const updated = { ...prev, [name]: finalVal };
      if (name === 'name') updated.fullName = finalVal;
      if (name === 'fullName') updated.name = finalVal;
      return updated;
    });
  };

  // Calculate 30 days deadline countdown
  const getDeadlineBadge = (row) => {
    const isDeactivated = ['DEACTIVATED', 'SUSPENDED'].includes(row.status) || ['DEACTIVATED', 'SUSPENDED'].includes(row.user?.status);
    if (!isDeactivated) return null;

    const deadline = row.purgeDeadline || (row.deactivatedAt ? new Date(row.deactivatedAt).getTime() + 30 * 24 * 60 * 60 * 1000 : null);
    let daysLeft = 30;
    if (deadline) {
      const diffMs = deadline - Date.now();
      daysLeft = Math.max(0, Math.ceil(diffMs / (24 * 60 * 60 * 1000)));
    }

    return (
      <div className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
        <Clock className="w-3 h-3 text-amber-600 animate-pulse" />
        <span>Purge in {daysLeft} days</span>
      </div>
    );
  };

  // Toggle Activate / Deactivate (30 Days Deadline)
  const handleToggleStatus = async (row, type) => {
    const targetKey = row.id || row.userId;
    setTogglingStatusId(targetKey);

    const currentStatus = row.status || row.user?.status || 'ACTIVE';
    const isFacility = type === 'clinics' || type === 'pharmacies';
    const newStatus = ['DEACTIVATED', 'SUSPENDED'].includes(currentStatus)
      ? 'ACTIVE'
      : (isFacility ? 'SUSPENDED' : 'DEACTIVATED');
    const roleMap = {
      clinics: 'PHARMACY',
      doctors: 'DOCTOR',
      pharmacies: 'PHARMACY',
      riders: 'RIDER',
      receptionists: 'RECEPTIONIST',
      users: 'PATIENT',
    };
    const roleName = roleMap[type] || 'PATIENT';
    const targetUserId = row.userId || row.user?.id || row.id;

    // Instant Optimistic UI Update (0ms)
    const updateList = (list) =>
      list.map((item) => {
        if (item.id === row.id || (row.userId && item.userId === row.userId)) {
          return {
            ...item,
            status: newStatus,
            purgeDeadline: newStatus !== 'ACTIVE' ? Date.now() + 30 * 24 * 60 * 60 * 1000 : null,
            deactivatedAt: newStatus !== 'ACTIVE' ? new Date().toISOString() : null,
            user: item.user ? { ...item.user, status: newStatus } : item.user,
          };
        }
        return item;
      });

    if (isFacility) {
      setClinics(updateList);
      setPharmacies(updateList);
    } else if (type === 'doctors') setDoctors(updateList);
    else if (type === 'riders') setRiders(updateList);
    else if (type === 'receptionists') setReceptionists(updateList);
    else if (type === 'users') setUsers(updateList);

    try {
      await adminApi.setStatus(targetUserId, roleName, newStatus, row);
      addToast(
        newStatus !== 'ACTIVE'
          ? `${row.fullName || row.name || 'Account'} suspended & blocked from login.`
          : `${row.fullName || row.name || 'Account'} activated and login restored!`,
        'success'
      );
    } catch (err) {
      addToast(err?.response?.data?.message || err.message || 'Failed to update account status.', 'error');
      await loadData(true);
    } finally {
      setTogglingStatusId(null);
    }
  };

  // Toggle Featured on Home Page with Live Loader/Disabled State
  const handleToggleFeatured = async (row, type) => {
    const targetKey = row.id || row.userId;
    setTogglingFeaturedId(targetKey);
    const newFeatured = !row.isFeatured;

    // Instant Optimistic UI Update
    const updateList = (list) =>
      list.map((item) => {
        if (item.id === row.id || (row.userId && item.userId === row.userId)) {
          return {
            ...item,
            isFeatured: newFeatured,
          };
        }
        return item;
      });

    if (type === 'clinics') setClinics(updateList);
    else if (type === 'doctors') setDoctors(updateList);
    else if (type === 'pharmacies') setPharmacies(updateList);

    try {
      await adminApi.toggleFeatured(row, type, newFeatured);

      addToast(
        newFeatured
          ? `⭐ ${row.fullName || row.name} is now FEATURED on the Home Page!`
          : `${row.fullName || row.name} removed from featured section.`,
        'success'
      );
    } catch (err) {
      addToast(err.message || 'Failed to update featured status', 'error');
      await loadData(true);
    } finally {
      setTogglingFeaturedId(null);
    }
  };

  // Toggle Primary Pharmacy (Exclusive: exactly one pharmacy is primary)
  const handleTogglePrimaryPharmacy = async (row) => {
    if (row.isPrimary) {
      addToast(`${row.name} is already the active Primary Pharmacy. To switch, toggle another pharmacy.`, 'info');
      return;
    }

    setTogglingPrimaryId(row.id);

    // Optimistic UI update: Only the clicked pharmacy becomes primary
    setPharmacies((prev) =>
      prev.map((p) => ({
        ...p,
        isPrimary: p.id === row.id,
      }))
    );

    try {
      await pharmacyApi.adminSetPrimary(row.id);
      addToast(
        `🏆 ${row.name} is now the Primary Pharmacy! All shop catalog orders & online prescriptions route exclusively to this store.`,
        'success'
      );
    } catch (err) {
      addToast(err.message || 'Failed to update Primary Pharmacy.', 'error');
      await loadData(true);
    } finally {
      setTogglingPrimaryId(null);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (row, type) => {
    const resolvedUserId =
      row.userId ||
      row.user?.id ||
      row.ownerId ||
      row.owner?.id ||
      row.managerId ||
      row.manager?.id ||
      (type === 'users' || type === 'receptionists' ? row.id : null);
    const resolvedPhone =
      row.phone ||
      row.user?.phone ||
      row.owner?.phone ||
      row.manager?.phone ||
      '';
    const resolvedEmail =
      row.email ||
      row.user?.email ||
      row.owner?.email ||
      row.manager?.email ||
      '';
    const resolvedName =
      row.name ||
      row.fullName ||
      row.user?.fullName ||
      row.owner?.fullName ||
      '';

    setItemToEdit({
      ...row,
      entityType: type,
      userId: resolvedUserId,
      phone: resolvedPhone,
      email: resolvedEmail,
    });
    setEditCustomSpecialization('');
    setEditFormData({
      id: row.id,
      userId: resolvedUserId,
      fullName: resolvedName,
      name: resolvedName,
      email: resolvedEmail,
      phone: resolvedPhone,
      imageUrl: row.imageUrl || row.user?.imageUrl || row.logoUrl || '',
      locationId: row.locationId || '',
      address: row.line1 || row.address || '',
      city: row.city || 'Durgapur',
      state: row.state || 'WB',
      pincode: row.pincode || '713216',
      status: row.user?.status || row.status || 'ACTIVE',
      isFeatured: Boolean(row.isFeatured),
      hasClinicService: row.hasClinicService ?? (type === 'clinics'),
      hasMedicineService: row.hasMedicineService ?? (type === 'pharmacies'),
      // Doctor
      specialization: extractSpecializationNames(row).join(', '),
      specializations: extractSpecializationNames(row),
      qualifications: row.qualifications || '',
      registrationNumber: row.registrationNumber || '',
      experienceYears: row.experienceYears !== undefined && row.experienceYears !== null && row.experienceYears !== '' ? String(row.experienceYears) : '',
      consultationFee: row.consultationFeePaise ? String((row.consultationFeePaise / 100).toFixed(0)) : '',
      // Clinic
      chamberCount: row.settings?.chamberCount || row.chamberCount || '6 Chambers',
      // Pharmacy
      licenseNumber: row.licenseNumber || '',
      gstin: row.gstin || '',
      pharmacyCode: row.pharmacyCode || '',
      // Rider
      vehicleType: row.vehicleType || 'Motorcycle',
      vehicleNumber: row.vehicleNumber || '',
      licenseNo: row.licenseNumber || row.licenseNo || '',
    });
    setIsEditModalOpen(true);
  };

  // Submit Edit Entity
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!itemToEdit) return;

    const origPhone = itemToEdit.phone || itemToEdit.user?.phone || itemToEdit.owner?.phone;
    const origEmail = itemToEdit.email || itemToEdit.user?.email || itemToEdit.owner?.email;
    const origUserId = itemToEdit.userId || itemToEdit.user?.id || itemToEdit.ownerId || itemToEdit.owner?.id;

    // Strict duplicate credential check (skips if phone/email was not changed)
    const conflict = checkCredentialConflict(
      editFormData.phone,
      editFormData.email,
      itemToEdit?.id,
      origUserId,
      origPhone,
      origEmail
    );
    if (conflict) {
      addToast(conflict.message, 'error');
      return;
    }

    setIsSubmitting(true);

    try {
      const type = itemToEdit.entityType;
      const targetId = itemToEdit.id;

      if (type === 'doctors') {
        const selectedSpecs = Array.isArray(editFormData.specializations) && editFormData.specializations.length > 0
          ? editFormData.specializations
          : extractSpecializationNames(editFormData);

        if (selectedSpecs.length === 0) {
          addToast('Please select at least one specialization.', 'error');
          setIsSubmitting(false);
          return;
        }

        const matchedIds = selectedSpecs
          .map((name) =>
            (specializations || []).find(
              (s) => (s.name || s).toLowerCase() === String(name).toLowerCase()
            )?.id
          )
          .filter(Boolean);

        await adminApi.updateDoctor(targetId, {
          userId: origUserId,
          originalPhone: origPhone,
          originalEmail: origEmail,
          fullName: editFormData.fullName,
          email: editFormData.email,
          phone: editFormData.phone.replace(/[^0-9]/g, ''),
          imageUrl: editFormData.imageUrl,
          isFeatured: Boolean(editFormData.isFeatured),
          specialization: selectedSpecs.join(', '),
          specializations: selectedSpecs,
          specializationIds: matchedIds.length === selectedSpecs.length ? matchedIds : undefined,
          qualifications: editFormData.qualifications,
          registrationNumber: editFormData.registrationNumber,
          experienceYears: editFormData.experienceYears !== '' && editFormData.experienceYears != null ? Number(editFormData.experienceYears) : null,
          consultationFeePaise: editFormData.consultationFee !== '' && editFormData.consultationFee != null ? Math.round(Number(editFormData.consultationFee) * 100) : 0,
        });
        addToast(`Doctor ${editFormData.fullName} details updated successfully!`, 'success');
        setEditCustomSpecialization('');
      } else if (type === 'pharmacies') {
        await adminApi.updatePharmacy(targetId, {
          userId: origUserId,
          originalPhone: origPhone,
          originalEmail: origEmail,
          name: editFormData.name,
          email: editFormData.email,
          phone: editFormData.phone.replace(/[^0-9]/g, ''),
          imageUrl: editFormData.imageUrl,
          isFeatured: Boolean(editFormData.isFeatured),
          hasClinicService: Boolean(editFormData.hasClinicService),
          hasMedicineService: editFormData.hasMedicineService !== false,
          licenseNumber: editFormData.licenseNumber,
          gstin: editFormData.gstin,
          pharmacyCode: editFormData.pharmacyCode,
          locationId: editFormData.locationId || undefined,
          line1: editFormData.address,
          city: editFormData.city,
          state: editFormData.state,
          pincode: editFormData.pincode,
        });
        addToast(`Pharmacy "${editFormData.name}" updated successfully!`, 'success');
      } else if (type === 'clinics') {
        await adminApi.updateClinic(targetId, {
          userId: origUserId,
          originalPhone: origPhone,
          originalEmail: origEmail,
          name: editFormData.name,
          email: editFormData.email,
          phone: editFormData.phone.replace(/[^0-9]/g, ''),
          imageUrl: editFormData.imageUrl,
          isFeatured: Boolean(editFormData.isFeatured),
          hasClinicService: editFormData.hasClinicService !== false,
          hasMedicineService: Boolean(editFormData.hasMedicineService),
          chamberCount: editFormData.chamberCount,
          locationId: editFormData.locationId || undefined,
          line1: editFormData.address,
          city: editFormData.city,
          state: editFormData.state,
          pincode: editFormData.pincode,
        });
        addToast(`Clinic "${editFormData.name}" updated successfully!`, 'success');
      } else if (type === 'riders') {
        await adminApi.updateRider(targetId, {
          userId: origUserId,
          originalPhone: origPhone,
          originalEmail: origEmail,
          fullName: editFormData.fullName,
          email: editFormData.email,
          phone: editFormData.phone.replace(/[^0-9]/g, ''),
          imageUrl: editFormData.imageUrl,
          vehicleType: editFormData.vehicleType,
          vehicleNumber: editFormData.vehicleNumber,
          licenseNumber: editFormData.licenseNo,
          city: editFormData.city,
        });
        addToast(`Rider ${editFormData.fullName} profile updated!`, 'success');
      } else if (type === 'receptionists') {
        await adminApi.updateUser(targetId, {
          originalPhone: origPhone,
          originalEmail: origEmail,
          fullName: editFormData.fullName,
          email: editFormData.email,
          phone: editFormData.phone.replace(/[^0-9]/g, ''),
          imageUrl: editFormData.imageUrl,
          status: editFormData.status || 'ACTIVE',
          roleName: 'RECEPTIONIST',
        });
        addToast(`Receptionist ${editFormData.fullName} profile updated!`, 'success');
      } else if (type === 'users') {
        await adminApi.updateUser(targetId, {
          originalPhone: origPhone,
          originalEmail: origEmail,
          fullName: editFormData.fullName,
          email: editFormData.email,
          phone: editFormData.phone.replace(/[^0-9]/g, ''),
          imageUrl: editFormData.imageUrl,
          status: editFormData.status || 'ACTIVE',
          roleName: itemToEdit.role?.name || itemToEdit.roleName || 'PATIENT',
        });
        addToast(`Patient ${editFormData.fullName} profile updated!`, 'success');
      }

      setIsEditModalOpen(false);
      setItemToEdit(null);
      await loadData(true);
    } catch (err) {
      addToast(err.message || 'Failed to update details.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Add Entity
  const handleAddSubmit = async (e) => {
    e.preventDefault();

    // Strict duplicate credential check
    const conflict = checkCredentialConflict(formData.phone, formData.email);
    if (conflict) {
      addToast(conflict.message, 'error');
      return;
    }

    setIsSubmitting(true);

    try {
      if (activeTab === 'doctors') {
        const selectedSpecs = Array.isArray(formData.specializations) && formData.specializations.length > 0
          ? formData.specializations
          : extractSpecializationNames(formData);

        if (selectedSpecs.length === 0) {
          addToast('Please select at least one specialization.', 'error');
          setIsSubmitting(false);
          return;
        }

        const matchedIds = selectedSpecs
          .map((name) =>
            (specializations || []).find(
              (s) => (s.name || s).toLowerCase() === String(name).toLowerCase()
            )?.id
          )
          .filter(Boolean);

        const payload = {
          fullName: formData.fullName,
          email: formData.email,
          phone: formData.phone.replace(/[^0-9]/g, ''),
          password: formData.password,
          imageUrl: formData.imageUrl,
          isFeatured: Boolean(formData.isFeatured),
          registrationNumber: formData.registrationNumber,
          qualifications: formData.qualifications,
          experienceYears: formData.experienceYears !== '' && formData.experienceYears != null ? Number(formData.experienceYears) : null,
          specialization: selectedSpecs.join(', '),
          specializations: selectedSpecs,
          specializationIds: matchedIds.length === selectedSpecs.length ? matchedIds : undefined,
          consultationFeePaise: formData.consultationFee !== '' && formData.consultationFee != null ? Math.round(Number(formData.consultationFee) * 100) : 0,
        };
        const created = await adminApi.createDoctor(payload);
        setDoctors((prev) => [created, ...prev]);
        addToast(`Doctor ${created.fullName} registered with photo! Profile active.`, 'success');
        setCustomSpecialization('');
      } else if (activeTab === 'pharmacies') {
        const payload = {
          name: formData.name,
          email: formData.email,
          phone: formData.phone.replace(/[^0-9]/g, ''),
          password: formData.password,
          imageUrl: formData.imageUrl,
          isFeatured: Boolean(formData.isFeatured),
          hasClinicService: Boolean(formData.hasClinicService),
          hasMedicineService: formData.hasMedicineService !== false,
          ownerName: formData.ownerName || formData.fullName,
          licenseNumber: formData.licenseNumber,
          gstin: formData.gstin,
          pharmacyCode: formData.pharmacyCode,
          locationId: formData.locationId || undefined,
          line1: formData.address,
          city: formData.city,
          state: formData.state,
          pincode: formData.pincode,
        };
        const created = await adminApi.createPharmacy(payload);
        setPharmacies((prev) => [created, ...prev]);
        addToast(`Pharmacy "${created.name}" and Pharmacist login created successfully!`, 'success');
      } else if (activeTab === 'clinics') {
        const payload = {
          name: formData.name,
          email: formData.email,
          phone: formData.phone.replace(/[^0-9]/g, ''),
          password: formData.password,
          imageUrl: formData.imageUrl,
          isFeatured: Boolean(formData.isFeatured),
          hasClinicService: formData.hasClinicService !== false,
          hasMedicineService: Boolean(formData.hasMedicineService),
          managerName: formData.managerName || formData.fullName,
          locationId: formData.locationId || undefined,
          line1: formData.address,
          city: formData.city,
          state: formData.state,
          pincode: formData.pincode,
          chamberCount: formData.chamberCount,
        };
        const created = await adminApi.createClinic(payload);
        setClinics((prev) => [created, ...prev]);
        addToast(`Clinic "${created.name}" profile and login created successfully!`, 'success');
      } else if (activeTab === 'riders') {
        const payload = {
          fullName: formData.fullName,
          email: formData.email,
          phone: formData.phone.replace(/[^0-9]/g, ''),
          password: formData.password,
          imageUrl: formData.imageUrl,
          vehicleType: formData.vehicleType,
          vehicleNumber: formData.vehicleNumber,
          licenseNumber: formData.licenseNo,
          city: formData.city,
        };
        const created = await adminApi.createRider(payload);
        setRiders((prev) => [created, ...prev]);
        addToast(`Rider ${created.user?.fullName || payload.fullName} registered! Login profile active.`, 'success');
      }

      setIsAddModalOpen(false);
      // Reset form
      setFormData({
        fullName: '',
        name: '',
        email: '',
        password: '',
        phone: '',
        address: '',
        locationId: '',
        city: 'Durgapur',
        state: 'WB',
        pincode: '713216',
        imageUrl: '',
        isFeatured: false,
        hasClinicService: true,
        hasMedicineService: false,
        registrationNumber: '',
        qualifications: '',
        experienceYears: '',
        specialization: 'General Physician',
        specializations: ['General Physician'],
        consultationFee: '',
        clinicName: '',
        ownerName: '',
        licenseNumber: '',
        gstin: '',
        pharmacyCode: '',
        managerName: '',
        chamberCount: '6 Chambers',
        vehicleType: 'Motorcycle',
        vehicleNumber: '',
        licenseNo: '',
      });
      await loadData();
    } catch (err) {
      addToast(err.message || 'Failed to create profile. Please check the entered data.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Assign Doctor to Clinic
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignData.clinicId || !assignData.doctorId) {
      addToast('Please select both a Clinic and a Doctor.', 'error');
      return;
    }
    setIsSubmitting(true);

    try {
      const selectedClinic = clinics.find((c) => c.id === assignData.clinicId);
      const selectedDoc = doctors.find((d) => d.id === assignData.doctorId);

      const assignResult = await adminApi.assignDoctorToClinic({
        clinicId: assignData.clinicId,
        doctorId: assignData.doctorId,
        consultationFeePaise: (Number(assignData.consultationFee) || 500) * 100,
        chamberNo: assignData.chamberNo,
        availableDays: assignData.availableDays,
        timeSlot: assignData.timeSlot,
        maxPatients: Number(assignData.maxPatients) || 25,
      });

      addToast(
        `Doctor ${selectedDoc?.fullName || 'Doctor'} assigned to ${selectedClinic?.name || 'Clinic'} (${assignData.chamberNo})!`,
        'success'
      );
      setIsAssignModalOpen(false);
      await loadData();
      {
        const sr = assignResult?.scheduleResult;
        if (sr) {
          if (sr.created > 0) addToast(sr.created + ' consultation session(s) saved for this doctor.', 'success');
          if (sr.note) addToast(sr.note, 'warning');
          if (sr.failed && sr.failed.length) addToast('Some timings were not saved: ' + sr.failed.join(' | '), 'warning');
        }
      }
    } catch (err) {
      addToast(err?.response?.data?.message || err.message || 'Failed to assign doctor.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete / Remove Item
  const handleDeleteConfirm = async () => {
    if (!itemToDelete) return;
    setIsSubmitting(true);

    try {
      const { id, userId, type } = itemToDelete;
      const targetUserId = userId || id;

      if (type === 'doctors') {
        await adminApi.deleteDoctor(id, targetUserId);
        setDoctors((prev) =>
          prev.filter((d) => d.id !== id && d.userId !== targetUserId && d.id !== targetUserId)
        );
        addToast('Doctor removed and login access deactivated.', 'success');
      } else if (type === 'pharmacies') {
        await adminApi.deletePharmacy(id, targetUserId);
        setPharmacies((prev) =>
          prev.filter((p) => p.id !== id && p.userId !== targetUserId && p.id !== targetUserId)
        );
        addToast('Pharmacy and owner account removed.', 'success');
      } else if (type === 'clinics') {
        await adminApi.deleteClinic(id, targetUserId);
        setClinics((prev) =>
          prev.filter((c) => c.id !== id && c.userId !== targetUserId && c.id !== targetUserId)
        );
        addToast('Clinic facility and login account removed.', 'success');
      } else if (type === 'riders') {
        await adminApi.deleteRider(id, targetUserId);
        setRiders((prev) =>
          prev.filter((r) => r.id !== id && r.userId !== targetUserId && r.id !== targetUserId)
        );
        addToast('Rider profile and login access removed.', 'success');
      } else if (type === 'users') {
        await adminApi.deactivateUser(targetUserId);
        setUsers((prev) =>
          prev.map((u) => (u.id === targetUserId ? { ...u, status: 'DEACTIVATED' } : u))
        );
        addToast('Patient account access deactivated.', 'success');
      }

      setItemToDelete(null);
      await loadData();
    } catch (err) {
      addToast(err.message || 'Failed to remove entity.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ================= COLUMNS CONFIGURATION =================

  const clinicColumns = [
    {
      header: 'Clinic & Photo',
      key: 'name',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-forest-50 border border-brandBorder-subtle overflow-hidden flex-shrink-0 flex items-center justify-center">
            {row.imageUrl ? (
              <img src={resolveImageUrl(row.imageUrl)} alt={row.name} className="w-full h-full object-cover"  onError={handleImageError} />
            ) : (
              <Building2 className="w-5 h-5 text-forest-700" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <p className="font-bold text-xs text-forest-900">{row.name}</p>
              {row.isPrimary && (
                <span className="text-[9px] font-bold bg-forest-800 text-white px-1.5 py-0.5 rounded">
                  Primary Hub
                </span>
              )}
            </div>
            <p className="text-[11px] text-brandText-secondary">{row.line1 || row.address}, {row.city}</p>
            <span className="inline-block mt-0.5 text-[10px] font-bold text-forest-700 bg-forest-50 px-1.5 py-0.5 rounded">
              Clinic Facility
            </span>
          </div>
        </div>
      ),
    },
    {
      header: 'Clinic Contact & Admin',
      key: 'contact',
      render: (row) => {
        const staff = row.staff?.[0]?.user;
        return (
          <div>
            <p className="text-xs font-semibold text-brandText-main">{staff?.fullName || row.manager?.fullName || row.managerName || row.name || 'Clinic Lead'}</p>
            <p className="text-[11px] text-brandText-secondary">{staff?.email || row.email}</p>
            <p className="text-[10px] text-brandText-muted font-mono">{staff?.phone || row.phone}</p>
          </div>
        );
      },
    },
    {
      header: 'City & Pincode',
      key: 'city',
      render: (row) => <span className="text-xs">{row.city} &bull; {row.pincode}</span>,
    },
    // {
    //   header: 'Featured on Home',
    //   key: 'featured',
    //   render: (row) => {
    //     const isTogglingFeatured = togglingFeaturedId === (row.id || row.userId);
    //     return (
    //       <button
    //         type="button"
    //         disabled={isTogglingFeatured}
    //         onClick={() => handleToggleFeatured(row, 'clinics')}
    //         className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold transition-all ${
    //           isTogglingFeatured ? 'opacity-60 cursor-not-allowed' : ''
    //         } ${
    //           row.isFeatured
    //             ? 'bg-amber-100 text-amber-800 border border-amber-300 shadow-sm'
    //             : 'bg-surface-warm text-brandText-muted hover:bg-forest-50 hover:text-forest-700 border border-brandBorder-subtle'
    //         }`}
    //         title="Toggle visibility on patient home page"
    //       >
    //         {isTogglingFeatured ? (
    //           <RefreshCw className="w-3.5 h-3.5 animate-spin text-current" />
    //         ) : (
    //           <Sparkles className={`w-3.5 h-3.5 ${row.isFeatured ? 'text-amber-600 fill-amber-500' : ''}`} />
    //         )}
    //         <span>{isTogglingFeatured ? 'Saving…' : row.isFeatured ? 'Featured' : 'Standard'}</span>
    //       </button>
    //     );
    //   },
    // },
    {
      header: 'Status & Deadline',
      key: 'status',
      render: (row) => (
        <div>
          <StatusBadge status={row.status || 'ACTIVE'} />
          {getDeadlineBadge(row)}
        </div>
      ),
    },
    {
      header: 'Actions',
      key: 'action',
      align: 'right',
      render: (row) => {
        const isDeactivated = ['DEACTIVATED', 'SUSPENDED'].includes(row.status) || ['DEACTIVATED', 'SUSPENDED'].includes(row.user?.status);
        const isToggling = togglingStatusId === (row.id || row.userId);
        return (
          <div className="flex items-center justify-end gap-1.5">
            {/* Activate / Deactivate (30d) */}
            <button
              type="button"
              disabled={isToggling}
              onClick={() => handleToggleStatus(row, 'clinics')}
              className={`px-2 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                isToggling ? 'opacity-60 cursor-not-allowed' : ''
              } ${
                isDeactivated
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
              }`}
              title={isDeactivated ? 'Activate Clinic' : 'Deactivate with 30-day purge deadline'}
            >
              {isToggling && <RefreshCw className="w-3 h-3 animate-spin text-current" />}
              <span>{isToggling ? 'Updating…' : isDeactivated ? 'Activate' : 'Deactivate (30d)'}</span>
            </button>

            {/* Change Password */}
            <button
              type="button"
              onClick={() => handleOpenPasswordModal(row, 'clinics')}
              className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors"
              title="Change Password"
            >
              <Lock className="w-4 h-4" />
            </button>

            {/* Edit */}
            <button
              type="button"
              onClick={() => handleOpenEdit(row, 'clinics')}
              className="p-1.5 text-forest-700 hover:text-forest-900 hover:bg-forest-50 rounded-lg transition-colors"
              title="Edit Clinic Details"
            >
              <Edit3 className="w-4 h-4" />
            </button>

            {/* Delete */}
            <button
              type="button"
              onClick={() =>
                setItemToDelete({
                  id: row.id,
                  userId: row.manager?.id || row.userId || row.staff?.[0]?.user?.id || row.id,
                  name: row.name,
                  type: 'clinics',
                })
              }
              className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors"
              title="Remove Clinic"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  const doctorColumns = [
    {
      header: 'Doctor & Photo',
      key: 'fullName',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-forest-50 border border-brandBorder-subtle overflow-hidden flex-shrink-0 flex items-center justify-center">
            {row.imageUrl ? (
              <img src={resolveImageUrl(row.imageUrl)} alt={row.fullName} className="w-full h-full object-cover"  onError={handleImageError} />
            ) : (
              <Stethoscope className="w-5 h-5 text-forest-700" />
            )}
          </div>
          <div>
            <p className="font-bold text-xs text-forest-900">{row.fullName}</p>
            <p className="text-[11px] text-forest-700 font-medium">
              {extractSpecializationNames(row).join(', ')}
            </p>
            <p className="text-[10px] text-brandText-muted">
              {[row.qualifications, row.registrationNumber ? `Reg: ${row.registrationNumber}` : ''].filter(Boolean).join(' • ') || '—'}
            </p>
          </div>
        </div>
      ),
    },
    {
      header: 'Login Email & Phone',
      key: 'email',
      render: (row) => (
        <div>
          <p className="text-xs font-semibold text-brandText-main">{row.user?.email || row.email}</p>
          <p className="text-[11px] text-brandText-secondary font-mono">{row.user?.phone || row.phone}</p>
        </div>
      ),
    },
    {
      header: 'Experience & Fee',
      key: 'experience',
      render: (row) => (
        <div>
          <span className="text-xs font-bold text-forest-900">{row.experienceYears ? `${row.experienceYears} yrs exp` : '—'}</span>
          <p className="text-[10px] text-brandText-muted">
            {row.consultationFeePaise > 0 ? `Fee: ₹${(row.consultationFeePaise / 100).toFixed(0)}` : 'Fee: —'}
          </p>
        </div>
      ),
    },
    // {
    //   header: 'Featured on Home',
    //   key: 'featured',
    //   render: (row) => {
    //     const isTogglingFeatured = togglingFeaturedId === (row.id || row.userId);
    //     return (
    //       <button
    //         type="button"
    //         disabled={isTogglingFeatured}
    //         onClick={() => handleToggleFeatured(row, 'doctors')}
    //         className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold transition-all ${
    //           isTogglingFeatured ? 'opacity-60 cursor-not-allowed' : ''
    //         } ${
    //           row.isFeatured
    //             ? 'bg-amber-100 text-amber-800 border border-amber-300 shadow-sm'
    //             : 'bg-surface-warm text-brandText-muted hover:bg-forest-50 hover:text-forest-700 border border-brandBorder-subtle'
    //         }`}
    //         title="Toggle visibility in Featured Doctors on home page"
    //       >
    //         {isTogglingFeatured ? (
    //           <RefreshCw className="w-3.5 h-3.5 animate-spin text-current" />
    //         ) : (
    //           <Sparkles className={`w-3.5 h-3.5 ${row.isFeatured ? 'text-amber-600 fill-amber-500' : ''}`} />
    //         )}
    //         <span>{isTogglingFeatured ? 'Saving…' : row.isFeatured ? 'Featured' : 'Standard'}</span>
    //       </button>
    //     );
    //   },
    // },
    {
      header: 'Status & Deadline',
      key: 'status',
      render: (row) => (
        <div>
          <StatusBadge status={row.user?.status || row.status || 'ACTIVE'} />
          {getDeadlineBadge(row)}
        </div>
      ),
    },
    {
      header: 'Actions',
      key: 'action',
      align: 'right',
      render: (row) => {
        const isDeactivated = (row.user?.status || row.status) === 'DEACTIVATED';
        const isToggling = togglingStatusId === (row.id || row.userId);
        return (
          <div className="flex items-center justify-end gap-1.5">
            {/* Activate / Deactivate (30d) */}
            <button
              type="button"
              disabled={isToggling}
              onClick={() => handleToggleStatus(row, 'doctors')}
              className={`px-2 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                isToggling ? 'opacity-60 cursor-not-allowed' : ''
              } ${
                isDeactivated
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
              }`}
              title={isDeactivated ? 'Activate Doctor' : 'Deactivate with 30-day purge deadline'}
            >
              {isToggling && <RefreshCw className="w-3 h-3 animate-spin text-current" />}
              <span>{isToggling ? 'Updating…' : isDeactivated ? 'Activate' : 'Deactivate (30d)'}</span>
            </button>

            {/* Change Password */}
            <button
              type="button"
              onClick={() => handleOpenPasswordModal(row, 'doctors')}
              className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors"
              title="Change Password"
            >
              <Lock className="w-4 h-4" />
            </button>

            {/* Edit */}
            <button
              type="button"
              onClick={() => handleOpenEdit(row, 'doctors')}
              className="p-1.5 text-forest-700 hover:text-forest-900 hover:bg-forest-50 rounded-lg transition-colors"
              title="Edit Doctor Details"
            >
              <Edit3 className="w-4 h-4" />
            </button>

            {/* Delete */}
            <button
              type="button"
              onClick={() =>
                setItemToDelete({
                  id: row.id,
                  userId: row.userId || row.user?.id || row.id,
                  name: row.fullName,
                  type: 'doctors',
                })
              }
              className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors"
              title="Remove Doctor"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  const pharmacyColumns = [
    {
      header: 'Pharmacy & Photo',
      key: 'name',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-forest-50 border border-brandBorder-subtle overflow-hidden flex-shrink-0 flex items-center justify-center">
            {row.imageUrl ? (
              <img src={resolveImageUrl(row.imageUrl)} alt={row.name} className="w-full h-full object-cover"  onError={handleImageError} />
            ) : (
              <Building2 className="w-5 h-5 text-forest-700" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <p className="font-bold text-xs text-forest-900">{row.name}</p>
              {row.isPrimary && (
                <span className="text-[9px] font-bold bg-forest-800 text-white px-1.5 py-0.5 rounded">
                  Primary Hub
                </span>
              )}
            </div>
            <p className="text-[11px] text-brandText-muted">
              {row.licenseNumber ? `License: ${row.licenseNumber}` : 'License: —'}
              {row.pharmacyCode ? ` • ID: ${row.pharmacyCode}` : ''}
              {row.gstin ? ` • GSTIN: ${row.gstin}` : ''}
            </p>
            <p className="text-[10px] text-brandText-secondary">{row.line1}, {row.city}</p>
          </div>
        </div>
      ),
    },
    {
      header: 'Pharmacist In-charge / Login',
      key: 'owner',
      render: (row) => {
        const staff = row.staff?.[0]?.user;
        return (
          <div>
            <p className="text-xs font-semibold text-brandText-main">{staff?.fullName || row.owner?.fullName || 'Pharmacist'}</p>
            <p className="text-[11px] text-brandText-secondary">{staff?.email || row.email}</p>
            <p className="text-[10px] text-brandText-muted font-mono">{staff?.phone || row.phone}</p>
          </div>
        );
      },
    },
    {
      header: 'City & State',
      key: 'city',
      render: (row) => <span className="text-xs">{row.city}, {row.state || 'West Bengal'}</span>,
    },
    {
      header: 'Primary Pharmacy',
      key: 'isPrimary',
      render: (row) => {
        const isToggling = togglingPrimaryId === row.id;
        const isPrim = Boolean(row.isPrimary);
        return (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isToggling}
              onClick={() => handleTogglePrimaryPharmacy(row)}
              className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                isPrim ? 'bg-forest-600' : 'bg-gray-300 hover:bg-gray-400'
              } ${isToggling ? 'opacity-60 cursor-not-allowed' : ''}`}
              title={
                isPrim
                  ? 'Active Primary Store (All online shop orders & prescriptions route here)'
                  : 'Click to make this the Primary Pharmacy (Turns off others)'
              }
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                  isPrim ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
            <span
              className={`text-xs font-bold inline-flex items-center gap-1 ${
                isPrim
                  ? 'text-forest-800 bg-forest-50 px-2 py-0.5 rounded-md border border-forest-200 shadow-xs'
                  : 'text-brandText-muted'
              }`}
            >
              {isToggling ? (
                <>
                  <RefreshCw className="w-3 h-3 animate-spin text-forest-700" />
                  <span>Updating…</span>
                </>
              ) : isPrim ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-forest-700" />
                  <span>Primary Hub</span>
                </>
              ) : (
                'Secondary'
              )}
            </span>
          </div>
        );
      },
    },
    // {
    //   header: 'Featured on Home',
    //   key: 'featured',
    //   render: (row) => {
    //     const isTogglingFeatured = togglingFeaturedId === (row.id || row.userId);
    //     return (
    //       <button
    //         type="button"
    //         disabled={isTogglingFeatured}
    //         onClick={() => handleToggleFeatured(row, 'pharmacies')}
    //         className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold transition-all ${
    //           isTogglingFeatured ? 'opacity-60 cursor-not-allowed' : ''
    //         } ${
    //           row.isFeatured
    //             ? 'bg-amber-100 text-amber-800 border border-amber-300 shadow-sm'
    //             : 'bg-surface-warm text-brandText-muted hover:bg-forest-50 hover:text-forest-700 border border-brandBorder-subtle'
    //         }`}
    //         title="Toggle visibility in Featured Pharmacies on home page"
    //       >
    //         {isTogglingFeatured ? (
    //           <RefreshCw className="w-3.5 h-3.5 animate-spin text-current" />
    //         ) : (
    //           <Sparkles className={`w-3.5 h-3.5 ${row.isFeatured ? 'text-amber-600 fill-amber-500' : ''}`} />
    //         )}
    //         <span>{isTogglingFeatured ? 'Saving…' : row.isFeatured ? 'Featured' : 'Standard'}</span>
    //       </button>
    //     );
    //   },
    // },
    {
      header: 'Status & Deadline',
      key: 'status',
      render: (row) => (
        <div>
          <StatusBadge status={row.status || 'ACTIVE'} />
          {getDeadlineBadge(row)}
        </div>
      ),
    },
    {
      header: 'Actions',
      key: 'action',
      align: 'right',
      render: (row) => {
        const isDeactivated = ['DEACTIVATED', 'SUSPENDED'].includes(row.status) || ['DEACTIVATED', 'SUSPENDED'].includes(row.user?.status);
        const isToggling = togglingStatusId === (row.id || row.userId);
        return (
          <div className="flex items-center justify-end gap-1.5">
            {/* Activate / Deactivate (30d) */}
            <button
              type="button"
              disabled={isToggling}
              onClick={() => handleToggleStatus(row, 'pharmacies')}
              className={`px-2 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                isToggling ? 'opacity-60 cursor-not-allowed' : ''
              } ${
                isDeactivated
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
              }`}
              title={isDeactivated ? 'Activate Pharmacy' : 'Deactivate with 30-day purge deadline'}
            >
              {isToggling && <RefreshCw className="w-3 h-3 animate-spin text-current" />}
              <span>{isToggling ? 'Updating…' : isDeactivated ? 'Activate' : 'Deactivate (30d)'}</span>
            </button>

            {/* Change Password */}
            <button
              type="button"
              onClick={() => handleOpenPasswordModal(row, 'pharmacies')}
              className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors"
              title="Change Password"
            >
              <Lock className="w-4 h-4" />
            </button>

            {/* Edit */}
            <button
              type="button"
              onClick={() => handleOpenEdit(row, 'pharmacies')}
              className="p-1.5 text-forest-700 hover:text-forest-900 hover:bg-forest-50 rounded-lg transition-colors"
              title="Edit Pharmacy Details"
            >
              <Edit3 className="w-4 h-4" />
            </button>

            {/* Delete */}
            <button
              type="button"
              onClick={() =>
                setItemToDelete({
                  id: row.id,
                  userId: row.owner?.id || row.userId || row.staff?.[0]?.user?.id || row.id,
                  name: row.name,
                  type: 'pharmacies',
                })
              }
              className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors"
              title="Remove Pharmacy"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  const riderColumns = [
    {
      header: 'Rider & Photo',
      key: 'name',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-forest-50 border border-brandBorder-subtle overflow-hidden flex-shrink-0 flex items-center justify-center">
            {row.imageUrl ? (
              <img src={resolveImageUrl(row.imageUrl)} alt={row.fullName} className="w-full h-full object-cover"  onError={handleImageError} />
            ) : (
              <Bike className="w-5 h-5 text-forest-700" />
            )}
          </div>
          <div>
            <p className="font-bold text-xs text-forest-900">{row.user?.fullName || row.fullName || 'Rider'}</p>
            <p className="text-[11px] text-forest-700 font-medium">
              {row.vehicleType || 'Motorcycle'} &bull; {row.vehicleNumber || 'Reg Pending'}
            </p>
            <p className="text-[10px] text-brandText-muted">DL: {row.licenseNumber || 'Verified'}</p>
          </div>
        </div>
      ),
    },
    {
      header: 'Login Email & Phone',
      key: 'email',
      render: (row) => (
        <div>
          <p className="text-xs font-semibold text-brandText-main">{row.user?.email || row.email}</p>
          <p className="text-[11px] text-brandText-secondary font-mono">{row.user?.phone || row.phone}</p>
        </div>
      ),
    },
    {
      header: 'Status & Deadline',
      key: 'status',
      render: (row) => (
        <div>
          <StatusBadge status={row.status || 'AVAILABLE'} />
          {getDeadlineBadge(row)}
        </div>
      ),
    },
    {
      header: 'Actions',
      key: 'action',
      align: 'right',
      render: (row) => {
        const isDeactivated = ['DEACTIVATED', 'SUSPENDED'].includes(row.status) || ['DEACTIVATED', 'SUSPENDED'].includes(row.user?.status);
        const isToggling = togglingStatusId === (row.id || row.userId);
        return (
          <div className="flex items-center justify-end gap-1.5">
            {/* Activate / Deactivate (30d) */}
            <button
              type="button"
              disabled={isToggling}
              onClick={() => handleToggleStatus(row, 'riders')}
              className={`px-2 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                isToggling ? 'opacity-60 cursor-not-allowed' : ''
              } ${
                isDeactivated
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
              }`}
              title={isDeactivated ? 'Activate Rider' : 'Deactivate with 30-day purge deadline'}
            >
              {isToggling && <RefreshCw className="w-3 h-3 animate-spin text-current" />}
              <span>{isToggling ? 'Updating…' : isDeactivated ? 'Activate' : 'Deactivate (30d)'}</span>
            </button>

            {/* Change Password */}
            <button
              type="button"
              onClick={() => handleOpenPasswordModal(row, 'riders')}
              className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors"
              title="Change Password"
            >
              <Lock className="w-4 h-4" />
            </button>

            {/* Edit */}
            <button
              type="button"
              onClick={() => handleOpenEdit(row, 'riders')}
              className="p-1.5 text-forest-700 hover:text-forest-900 hover:bg-forest-50 rounded-lg transition-colors"
              title="Edit Rider Details"
            >
              <Edit3 className="w-4 h-4" />
            </button>

            {/* Delete */}
            <button
              type="button"
              onClick={() =>
                setItemToDelete({
                  id: row.id,
                  userId: row.userId || row.user?.id || row.id,
                  name: row.user?.fullName || row.fullName || 'Rider',
                  type: 'riders',
                })
              }
              className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors"
              title="Remove Rider"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  const userColumns = [
    {
      header: 'Patient & Photo',
      key: 'fullName',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-forest-50 border border-brandBorder-subtle overflow-hidden flex-shrink-0 flex items-center justify-center">
            {row.imageUrl ? (
              <img src={resolveImageUrl(row.imageUrl)} alt={row.fullName} className="w-full h-full object-cover"  onError={handleImageError} />
            ) : (
              <User className="w-5 h-5 text-forest-700" />
            )}
          </div>
          <div>
            <p className="font-bold text-xs text-forest-900">{row.fullName || 'Patient'}</p>
            <span className="text-[10px] font-bold text-forest-700 bg-forest-50 px-1.5 py-0.5 rounded uppercase">
              PATIENT
            </span>
          </div>
        </div>
      ),
    },
    {
      header: 'Registered Phone & Email',
      key: 'contact',
      render: (row) => (
        <div>
          <p className="text-xs font-semibold font-mono text-brandText-main">+91 {row.phone}</p>
          <p className="text-[11px] text-brandText-secondary">{row.email || 'No email registered'}</p>
        </div>
      ),
    },
    {
      header: 'Joined Date',
      key: 'createdAt',
      render: (row) => (
        <span className="text-xs text-brandText-secondary">
          {row.createdAt ? new Date(row.createdAt).toLocaleDateString('en-IN') : 'Recent'}
        </span>
      ),
    },
    {
      header: 'Account Status & Deadline',
      key: 'status',
      render: (row) => (
        <div>
          <StatusBadge status={row.status || 'ACTIVE'} />
          {getDeadlineBadge(row)}
        </div>
      ),
    },
    {
      header: 'Actions',
      key: 'action',
      align: 'right',
      render: (row) => {
        const isDeactivated = ['DEACTIVATED', 'SUSPENDED'].includes(row.status) || ['DEACTIVATED', 'SUSPENDED'].includes(row.user?.status);
        const isToggling = togglingStatusId === (row.id || row.userId);
        return (
          <div className="flex items-center justify-end gap-1.5">
            {/* Activate / Deactivate (30d) */}
            <button
              type="button"
              disabled={isToggling}
              onClick={() => handleToggleStatus(row, 'users')}
              className={`px-2 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                isToggling ? 'opacity-60 cursor-not-allowed' : ''
              } ${
                isDeactivated
                  ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
              }`}
              title={isDeactivated ? 'Activate Patient' : 'Deactivate with 30-day purge deadline'}
            >
              {isToggling && <RefreshCw className="w-3 h-3 animate-spin text-current" />}
              <span>{isToggling ? 'Updating…' : isDeactivated ? 'Activate' : 'Deactivate (30d)'}</span>
            </button>

            {/* Change Password */}
            <button
              type="button"
              onClick={() => handleOpenPasswordModal(row, 'users')}
              className="p-1.5 text-amber-600 hover:text-amber-800 hover:bg-amber-50 rounded-lg transition-colors"
              title="Change Password"
            >
              <Lock className="w-4 h-4" />
            </button>

            {/* Edit */}
            <button
              type="button"
              onClick={() => handleOpenEdit(row, 'users')}
              className="p-1.5 text-forest-700 hover:text-forest-900 hover:bg-forest-50 rounded-lg transition-colors"
              title="Edit Patient Details"
            >
              <Edit3 className="w-4 h-4" />
            </button>

            {/* Delete */}
            <button
              type="button"
              onClick={() =>
                setItemToDelete({
                  id: row.id,
                  userId: row.id,
                  name: row.fullName || row.phone,
                  type: 'users',
                })
              }
              className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors"
              title="Delete Patient Profile"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  const locationColumns = [
    {
      header: 'Locality & Area Hub',
      key: 'area',
      render: (row) => (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-forest-50 border border-brandBorder-subtle overflow-hidden flex-shrink-0 flex items-center justify-center">
            <MapPin className="w-5 h-5 text-forest-700" />
          </div>
          <div>
            <p className="font-bold text-xs text-forest-900">{row.area || row.city || 'Hub Location'}</p>
            <p className="text-[11px] text-brandText-secondary">{row.city}, {row.state || 'WB'}</p>
            <span className="inline-block mt-0.5 text-[10px] font-mono font-bold text-forest-700 bg-forest-50 px-1.5 py-0.5 rounded">
              PIN: {row.pincode}
            </span>
          </div>
        </div>
      ),
    },
    {
      header: 'City & State',
      key: 'city',
      render: (row) => (
        <div>
          <span className="text-xs font-semibold text-brandText-main">{row.city}</span>
          <p className="text-[11px] text-brandText-muted">{row.state || 'WB'}, India</p>
        </div>
      ),
    },
    {
      header: 'Postal Pincode',
      key: 'pincode',
      render: (row) => (
        <span className="text-xs font-mono font-bold bg-surface-warm px-2 py-1 rounded-lg border border-brandBorder-subtle">
          {row.pincode}
        </span>
      ),
    },
    {
      header: 'Linked Facilities',
      key: 'facilities',
      render: (row) => {
        const linkedClinics = clinics.filter(
          (c) => c.locationId === row.id || (c.city?.toLowerCase() === row.city?.toLowerCase() && c.pincode === row.pincode)
        );
        const linkedPharms = pharmacies.filter(
          (p) => p.locationId === row.id || (p.city?.toLowerCase() === row.city?.toLowerCase() && p.pincode === row.pincode)
        );
        const total = linkedClinics.length + linkedPharms.length;
        return (
          <div>
            <span className="text-xs font-semibold text-forest-800">
              {total} Service Hub{total === 1 ? '' : 's'}
            </span>
            <p className="text-[10px] text-brandText-muted">
              {linkedClinics.length} clinics &bull; {linkedPharms.length} pharmacies
            </p>
          </div>
        );
      },
    },
    {
      header: 'Status',
      key: 'isActive',
      render: (row) => (
        <StatusBadge status={row.isActive !== false ? 'ACTIVE' : 'INACTIVE'} />
      ),
    },
    {
      header: 'Actions',
      key: 'action',
      align: 'right',
      render: (row) => {
        const isActive = row.isActive !== false;
        const isToggling = togglingStatusId === row.id;
        return (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setEditingLocation(row);
                setLocationFormData({
                  city: row.city || '',
                  area: row.area || '',
                  state: row.state || 'WB',
                  pincode: row.pincode || '',
                });
                setIsAddLocationModalOpen(true);
              }}
              className="p-1.5 text-forest-700 hover:text-forest-900 hover:bg-forest-50 rounded-lg transition-colors"
              title="Edit Location"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={isToggling}
              onClick={async () => {
                if (!window.confirm(`Delete location "${row.area || row.city}, ${row.city}" (PIN: ${row.pincode})? This cannot be undone.`)) {
                  return;
                }
                setTogglingStatusId(row.id);
                try {
                  await adminApi.deleteLocation(row.id);
                  setLocations((prev) => prev.filter((l) => l.id !== row.id));
                  addToast(`Location "${row.area || row.city}" deleted successfully.`, 'success');
                } catch (e) {
                  addToast(e.response?.data?.message || e.message || 'Failed to delete location.', 'error');
                } finally {
                  setTogglingStatusId(null);
                }
              }}
              className="p-1.5 text-rose-600 hover:text-rose-800 hover:bg-rose-50 rounded-lg transition-colors"
              title="Delete Location"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-forest-900 tracking-tight">
            Staff Management
          </h1>
          <p className="text-xs sm:text-sm text-brandText-secondary mt-1">
            Manage authenticated profiles, image avatars, 30-day deactivation deadlines, clinic assignments & featured displays.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData(true)}
            isLoading={isSyncing}
            leftIcon={RefreshCw}
            className="text-xs"
          >
            Sync
          </Button>

          {activeTab !== 'users' && (
            <Button
              variant="primary"
              size="sm"
              leftIcon={Plus}
              onClick={() => {
                if (activeTab === 'locations') {
                  setIsAddLocationModalOpen(true);
                } else {
                  setIsAddModalOpen(true);
                }
              }}
              className="text-xs shadow-card font-bold"
            >
              Add {activeTab === 'clinics' ? 'Clinic' : activeTab === 'doctors' ? 'Doctor' : activeTab === 'pharmacies' ? 'Pharmacy' : activeTab === 'locations' ? 'Location' : 'Rider'}
            </Button>
          )}
        </div>
      </div>

      {/* Dedicated Management Tabs */}
      <div className="flex items-center gap-1.5 sm:gap-2 border-b border-brandBorder-subtle pb-2 overflow-x-auto no-scrollbar">
        <button
          onClick={() => handleTabChange('clinics')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'clinics'
              ? 'bg-forest-800 text-white shadow-sm'
              : 'text-brandText-secondary hover:bg-forest-50 hover:text-forest-800'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Clinics ({isLoading ? '...' : clinics.length})</span>
        </button>

        <button
          onClick={() => handleTabChange('doctors')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'doctors'
              ? 'bg-forest-800 text-white shadow-sm'
              : 'text-brandText-secondary hover:bg-forest-50 hover:text-forest-800'
          }`}
        >
          <Stethoscope className="w-4 h-4" />
          <span>Doctors ({isLoading ? '...' : doctors.length})</span>
        </button>

        <button
          onClick={() => handleTabChange('pharmacies')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'pharmacies'
              ? 'bg-forest-800 text-white shadow-sm'
              : 'text-brandText-secondary hover:bg-forest-50 hover:text-forest-800'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Pharmacies ({isLoading ? '...' : pharmacies.length})</span>
        </button>

        <button
          onClick={() => handleTabChange('riders')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'riders'
              ? 'bg-forest-800 text-white shadow-sm'
              : 'text-brandText-secondary hover:bg-forest-50 hover:text-forest-800'
          }`}
        >
          <Bike className="w-4 h-4" />
          <span>Riders ({isLoading ? '...' : riders.length})</span>
        </button>

        <button
          onClick={() => handleTabChange('locations')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'locations'
              ? 'bg-forest-800 text-white shadow-sm'
              : 'text-brandText-secondary hover:bg-forest-50 hover:text-forest-800'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>Locations ({isLoading ? '...' : locations.length})</span>
        </button>

        <button
          onClick={() => handleTabChange('users')}
          className={`flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
            activeTab === 'users'
              ? 'bg-forest-800 text-white shadow-sm'
              : 'text-brandText-secondary hover:bg-forest-50 hover:text-forest-800'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Patients ({isLoading ? '...' : users.length})</span>
        </button>
      </div>

      {/* Main Data Tables with Dedicated Skeleton Loaders per Section */}
      {activeTab === 'clinics' && (
        <DataTable
          columns={clinicColumns}
          data={clinics}
          searchKey="name"
          searchPlaceholder="Search clinic by name or city..."
          isLoading={isLoading}
        />
      )}

      {activeTab === 'doctors' && (
        <DataTable
          columns={doctorColumns}
          data={doctors}
          searchKey="fullName"
          searchPlaceholder="Search doctor by name, qualification or specialization..."
          isLoading={isLoading}
        />
      )}

      {activeTab === 'pharmacies' && (
        <DataTable
          columns={pharmacyColumns}
          data={pharmacies}
          searchKey="name"
          searchPlaceholder="Search pharmacy store by name or license..."
          isLoading={isLoading}
        />
      )}

      {activeTab === 'riders' && (
        <DataTable
          columns={riderColumns}
          data={riders}
          searchKey="fullName"
          searchPlaceholder="Search rider by name, phone or vehicle..."
          isLoading={isLoading}
        />
      )}

      {activeTab === 'locations' && (
        <DataTable
          columns={locationColumns}
          data={locations}
          searchKey="area"
          searchPlaceholder="Search location by area hub, city or pincode..."
          isLoading={isLoading}
        />
      )}

      {activeTab === 'users' && (
        <DataTable
          columns={userColumns}
          data={users}
          searchKey="fullName"
          searchPlaceholder="Search registered patient by name or phone..."
          isLoading={isLoading}
        />
      )}

      {/* ============================================================== */}
      {/* MODAL: ADD NEW ENTITY WITH IMAGE OPTION (Requirement 5)        */}
      {/* ============================================================== */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm transition-opacity"
            onClick={() => setIsAddModalOpen(false)}
          />
          <div className="min-h-full flex items-center justify-center p-3 sm:p-4 text-center">
            <div className="w-full max-w-xl bg-surface-pure rounded-3xl p-6 sm:p-7 shadow-floating border border-brandBorder-subtle text-left relative overflow-hidden animate-scale-up my-6">
              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-brandBorder-subtle">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-forest-50 border border-forest-100 flex items-center justify-center text-forest-700">
                    {activeTab === 'clinics' ? (
                      <Activity className="w-5 h-5" />
                    ) : activeTab === 'doctors' ? (
                      <Stethoscope className="w-5 h-5" />
                    ) : activeTab === 'pharmacies' ? (
                      <Building2 className="w-5 h-5" />
                    ) : (
                      <Bike className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <h2 className="text-lg font-heading font-extrabold text-forest-800">
                      Add New {activeTab === 'clinics' ? 'Clinic Facility' : activeTab === 'doctors' ? 'Doctor Profile' : activeTab === 'pharmacies' ? 'Pharmacy & Pharmacist' : 'Delivery Rider'}
                    </h2>
                    <p className="text-xs text-brandText-secondary">
                      Create verified entity profile with photo and dedicated login credentials.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-2 text-brandText-secondary hover:text-forest-700 hover:bg-forest-50 rounded-full"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleAddSubmit} className="mt-4 space-y-4">
                {/* Drag and Drop Image Upload */}
                <ImageDropzone
                  value={formData.imageUrl}
                  onChange={(img) => setFormData((prev) => ({ ...prev, imageUrl: img }))}
                  label={
                    activeTab === 'clinics'
                      ? 'Clinic / Facility Photo'
                      : activeTab === 'doctors'
                      ? 'Doctor Profile Photo'
                      : activeTab === 'pharmacies'
                      ? 'Pharmacy Store Front / Logo'
                      : 'Rider Profile Photo'
                  }
                  description="Drag & drop profile photo here or click to browse. Shown on search and booking."
                  aspectRatio="square"
                />

                {/* 1. Name */}
                {activeTab === 'clinics' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        Clinic / Polyclinic Name *
                      </label>
                      <input
                        type="text"
                        required
                        name="name"
                        value={formData.name}
                        onChange={handleInputChange}
                        placeholder="e.g. Apollo Clinic Salt Lake"
                        className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        Clinic Manager / Admin Name *
                      </label>
                      <input
                        type="text"
                        required
                        name="managerName"
                        value={formData.managerName}
                        onChange={handleInputChange}
                        placeholder="e.g. Sujit Sen"
                        className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                  </div>
                ) : activeTab === 'pharmacies' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        Pharmacy Store Name *
                      </label>
                      <input
                        type="text"
                        required
                        name="name"
                        value={formData.name}
                        onChange={handleInputChange}
                        placeholder="e.g. MedPlus Pharmacy Sector V"
                        className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        Pharmacist / In-charge Name *
                      </label>
                      <input
                        type="text"
                        required
                        name="ownerName"
                        value={formData.ownerName}
                        onChange={handleInputChange}
                        placeholder="e.g. Subhash Bose"
                        className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-brandText-main mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      name="fullName"
                      value={formData.fullName}
                      onChange={handleInputChange}
                      placeholder={activeTab === 'doctors' ? 'e.g. Dr. Debabrata Mukherjee' : 'e.g. Rahul Das'}
                      className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                    />
                  </div>
                )}

                {/* 2. Dedicated Credentials (Email & Password) */}
                <div className="p-3.5 bg-forest-50/70 border border-forest-100 rounded-2xl space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-forest-800">
                    <Shield className="w-3.5 h-3.5 text-forest-600" />
                    <span>Dedicated Staff & Workspace Login Credentials</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        Login Email Address *
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-brandText-muted absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          name="email"
                          value={formData.email}
                          onChange={handleInputChange}
                          placeholder="e.g. staff@oshudwala.in"
                          className={`w-full pl-9 pr-3 py-2 text-xs bg-surface-pure border rounded-xl focus:outline-none transition-colors ${
                            addEmailConflict
                              ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                              : 'border-brandBorder-subtle focus:border-forest-500'
                          }`}
                        />
                      </div>
                      {addEmailConflict && (
                        <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 flex-shrink-0" />
                          {addEmailConflict}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        Password (min. 8 characters) *
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-brandText-muted absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          name="password"
                          value={formData.password}
                          onChange={handleInputChange}
                          placeholder="••••••••"
                          className="w-full pl-9 pr-9 py-2 text-xs bg-surface-pure border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-brandText-muted p-0.5"
                        >
                          {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-brandText-main mb-1">
                      {activeTab === 'doctors' ? 'Contact Mobile Number (Optional)' : 'Contact Mobile Number (10 digits) *'}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-forest-700">
                        +91
                      </span>
                      <input
                        type="tel"
                        required={activeTab !== 'doctors'}
                        maxLength={10}
                        name="phone"
                        value={formData.phone}
                        onChange={handleInputChange}
                        placeholder="9876543210"
                        className={`w-full pl-12 pr-3 py-2 text-xs bg-surface-pure border rounded-xl focus:outline-none font-mono transition-colors ${
                          addPhoneConflict
                            ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                            : 'border-brandBorder-subtle focus:border-forest-500'
                        }`}
                      />
                    </div>
                    {addPhoneConflict && (
                      <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        {addPhoneConflict}
                      </p>
                    )}
                  </div>
                </div>

                {/* 3. Entity Specific Fields */}
                {activeTab === 'doctors' && (
                  <div className="space-y-3">
                    <MultiSpecializationSelect
                      label="Specializations *"
                      selectedNames={formData.specializations}
                      availableSpecializations={allSpecializationsList}
                      onChange={(names) =>
                        setFormData((prev) => ({
                          ...prev,
                          specializations: names,
                          specialization: names.join(', '),
                        }))
                      }
                      onCreateSpecialization={async (name) => {
                        const createdSpec = await adminApi.createSpecialization(name);
                        if (createdSpec?.id) {
                          setSpecializations((prev) => [...prev, createdSpec]);
                        }
                        return createdSpec;
                      }}
                    />

                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        Qualifications & Degrees
                      </label>
                      <input
                        type="text"
                        name="qualifications"
                        value={formData.qualifications}
                        onChange={handleInputChange}
                        placeholder="e.g. MBBS, MD (Cardio)"
                        className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">
                          Reg Number
                        </label>
                        <input
                          type="text"
                          name="registrationNumber"
                          value={formData.registrationNumber}
                          onChange={handleInputChange}
                          placeholder="WBMC-78912"
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">
                          Experience (Yrs)
                        </label>
                        <input
                          type="number"
                          name="experienceYears"
                          value={formData.experienceYears}
                          onChange={handleInputChange}
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {(activeTab === 'pharmacies' || activeTab === 'clinics') && (
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-brandText-main">
                          Operational Service Location Hub *
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsAddLocationModalOpen(true)}
                          className="text-[11px] font-bold text-forest-700 hover:text-forest-900 flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Add Location
                        </button>
                      </div>
                      <select
                        name="locationId"
                        value={formData.locationId || ''}
                        onChange={handleLocationSelect}
                        required
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-medium"
                      >
                        <option value="">-- Select Stored Operational Location Hub --</option>
                        {locations.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.area ? `${loc.area}, ` : ''}{loc.city} &bull; PIN: {loc.pincode} ({loc.state || 'WB'})
                          </option>
                        ))}
                      </select>
                      {formData.locationId ? (
                        <div className="mt-1.5 p-2 bg-forest-50/80 border border-forest-200/80 rounded-xl flex items-center justify-between text-[11px] text-forest-800">
                          <div className="flex items-center gap-1.5 font-medium">
                            <MapPin className="w-3.5 h-3.5 text-forest-600 flex-shrink-0" />
                            <span>{formData.city}, {formData.state} &bull; <span className="font-mono font-bold">{formData.pincode}</span></span>
                          </div>
                          <span className="text-[10px] font-bold bg-forest-200/60 px-1.5 py-0.5 rounded text-forest-900">
                            Linked Hub
                          </span>
                        </div>
                      ) : (
                        <p className="text-[10px] text-amber-700 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 flex-shrink-0" />
                          Select an operational location hub from the dropdown list.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        Physical Address Line 1 (Street / Building) *
                      </label>
                      <input
                        type="text"
                        required
                        name="address"
                        value={formData.address}
                        onChange={handleInputChange}
                        placeholder="e.g. Ground Floor, City Centre Complex, Main Bypass"
                        className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>

                    <div className={`grid grid-cols-1 ${activeTab === 'pharmacies' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">City</label>
                        <input
                          type="text"
                          name="city"
                          value={formData.city}
                          readOnly
                          className="w-full px-3 py-2 text-xs bg-surface-warm/70 border border-brandBorder-subtle rounded-xl text-brandText-secondary font-medium cursor-not-allowed"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">Pincode</label>
                        <input
                          type="text"
                          maxLength={6}
                          name="pincode"
                          value={formData.pincode}
                          readOnly
                          className="w-full px-3 py-2 text-xs bg-surface-warm/70 border border-brandBorder-subtle rounded-xl text-brandText-secondary font-medium font-mono cursor-not-allowed"
                        />
                      </div>
                      {activeTab === 'pharmacies' && (
                        <div>
                          <label className="block text-xs font-semibold text-brandText-main mb-1">
                            Drug License No.
                          </label>
                          <input
                            type="text"
                            name="licenseNumber"
                            value={formData.licenseNumber}
                            onChange={handleInputChange}
                            placeholder="Optional"
                            className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                          />
                        </div>
                      )}
                    </div>

                    {activeTab === 'pharmacies' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-brandText-main mb-1">
                            GSTIN Number <span className="text-[10px] font-normal text-brandText-muted">(Optional)</span>
                          </label>
                          <input
                            type="text"
                            name="gstin"
                            value={formData.gstin}
                            onChange={(e) =>
                              setFormData((prev) => ({ ...prev, gstin: e.target.value.toUpperCase() }))
                            }
                            placeholder="19AABCU9603R1ZM"
                            maxLength={30}
                            className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-brandText-main mb-1">
                            Pharmacist ID <span className="text-[10px] font-normal text-brandText-muted">(Optional)</span>
                          </label>
                          <input
                            type="text"
                            name="pharmacyCode"
                            value={formData.pharmacyCode}
                            onChange={handleInputChange}
                            placeholder="Enter pharmacist ID"
                            maxLength={60}
                            className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {/* Active Facility Services (hasClinicService & hasMedicineService) */}
                    <div className="p-3.5 bg-forest-50/80 border border-forest-200/80 rounded-2xl space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-forest-800">
                        <Sliders className="w-3.5 h-3.5 text-forest-600" />
                        <span>Facility Services Configuration</span>
                      </div>
                      <p className="text-[11px] text-brandText-secondary">
                        Configure enabled services for this facility. A facility can offer both clinic chambers and medicine delivery simultaneously.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                          formData.hasClinicService ? 'bg-white border-forest-500 shadow-xs' : 'bg-surface-warm border-brandBorder-subtle'
                        }`}>
                          <input
                            type="checkbox"
                            name="hasClinicService"
                            checked={Boolean(formData.hasClinicService)}
                            onChange={(e) => setFormData((prev) => ({ ...prev, hasClinicService: e.target.checked }))}
                            className="mt-0.5 rounded text-forest-700 focus:ring-forest-500"
                          />
                          <div>
                            <span className="block text-xs font-bold text-forest-900">Clinic Access</span>
                            <span className="block text-[10px] text-brandText-muted">Doctor consultations & appointments</span>
                          </div>
                        </label>

                        <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                          formData.hasMedicineService ? 'bg-white border-forest-500 shadow-xs' : 'bg-surface-warm border-brandBorder-subtle'
                        }`}>
                          <input
                            type="checkbox"
                            name="hasMedicineService"
                            checked={Boolean(formData.hasMedicineService)}
                            onChange={(e) => setFormData((prev) => ({ ...prev, hasMedicineService: e.target.checked }))}
                            className="mt-0.5 rounded text-forest-700 focus:ring-forest-500"
                          />
                          <div>
                            <span className="block text-xs font-bold text-forest-900">Pharmacy Access</span>
                            <span className="block text-[10px] text-brandText-muted">Prescription upload & orders</span>
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* Featured on Home Page Toggle */}
                {(activeTab === 'pharmacies' || activeTab === 'clinics' || activeTab === 'doctors') && (
                  <div className="flex items-center justify-between p-3 bg-amber-50/60 border border-amber-200/60 rounded-xl">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-600 fill-amber-500" />
                      <div>
                        <span className="block text-xs font-bold text-amber-950">Show in Featured Section on Home Page</span>
                        <span className="block text-[10px] text-brandText-secondary">Show this profile in featured sections on the patient homepage</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      name="isFeatured"
                      checked={Boolean(formData.isFeatured)}
                      onChange={(e) => setFormData((prev) => ({ ...prev, isFeatured: e.target.checked }))}
                      className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4"
                    />
                  </div>
                )}

                {activeTab === 'riders' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        Vehicle Type
                      </label>
                      <select
                        name="vehicleType"
                        value={formData.vehicleType}
                        onChange={handleInputChange}
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      >
                        <option value="Motorcycle">Motorcycle</option>
                        <option value="Scooter">Scooter</option>
                        <option value="EV Bike">EV Bike</option>
                        <option value="Bicycle">Bicycle</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        Vehicle Reg Number
                      </label>
                      <input
                        type="text"
                        name="vehicleNumber"
                        value={formData.vehicleNumber}
                        onChange={handleInputChange}
                        placeholder="WB-02-AK-9921"
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">
                        City Zone
                      </label>
                      <input
                        type="text"
                        name="city"
                        value={formData.city}
                        onChange={handleInputChange}
                        placeholder="Kolkata South"
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                  </div>
                )}

                {/* Submit Actions */}
                <div className="pt-3 border-t border-brandBorder-subtle flex items-center justify-end gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsAddModalOpen(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={isSubmitting}
                    disabled={isSubmitting}
                    className="font-bold shadow-card px-5"
                  >
                    Save & Create Profile
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: EDIT ENTITY DETAILS (Requirement 6)                     */}
      {/* ============================================================== */}
      {isEditModalOpen && itemToEdit && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm transition-opacity"
            onClick={() => setIsEditModalOpen(false)}
          />
          <div className="min-h-full flex items-center justify-center p-3 sm:p-4 text-center">
            <div className="w-full max-w-xl bg-surface-pure rounded-3xl p-6 sm:p-7 shadow-floating border border-brandBorder-subtle text-left relative overflow-hidden animate-scale-up my-6">
              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-brandBorder-subtle">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-forest-50 border border-forest-100 flex items-center justify-center text-forest-700">
                    <Edit3 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-heading font-extrabold text-forest-800">
                      Edit {itemToEdit.fullName || itemToEdit.name || 'Profile'}
                    </h2>
                    <p className="text-xs text-brandText-secondary">
                      Update contact, images, credentials, and parameters.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIsEditModalOpen(false)}
                  className="p-2 text-brandText-secondary hover:text-forest-700 hover:bg-forest-50 rounded-full"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
                {/* Drag and Drop Image Upload */}
                <ImageDropzone
                  value={editFormData.imageUrl || ''}
                  onChange={(img) => setEditFormData((prev) => ({ ...prev, imageUrl: img }))}
                  label={
                    itemToEdit?.entityType === 'clinics'
                      ? 'Clinic / Facility Photo'
                      : itemToEdit?.entityType === 'doctors'
                      ? 'Doctor Profile Photo'
                      : itemToEdit?.entityType === 'pharmacies'
                      ? 'Pharmacy Store Front / Logo'
                      : 'Rider Profile Photo'
                  }
                  description="Drag & drop new photo or click to browse from device."
                  aspectRatio="square"
                />

                {/* Common fields: Name, Email, Phone */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-brandText-main mb-1">
                      {itemToEdit.entityType === 'clinics' ? 'Clinic Name' : itemToEdit.entityType === 'pharmacies' ? 'Store Name' : 'Full Name'} *
                    </label>
                    <input
                      type="text"
                      required
                      name={itemToEdit.entityType === 'clinics' || itemToEdit.entityType === 'pharmacies' ? 'name' : 'fullName'}
                      value={itemToEdit.entityType === 'clinics' || itemToEdit.entityType === 'pharmacies' ? editFormData.name : editFormData.fullName}
                      onChange={handleEditInputChange}
                      className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-brandText-main mb-1">
                      Login Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      name="email"
                      value={editFormData.email || ''}
                      onChange={handleEditInputChange}
                      className={`w-full px-3.5 py-2 text-xs bg-surface-warm border rounded-xl focus:outline-none transition-colors ${
                        editEmailConflict
                          ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                          : 'border-brandBorder-subtle focus:border-forest-500'
                      }`}
                    />
                    {editEmailConflict && (
                      <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 flex-shrink-0" />
                        {editEmailConflict}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brandText-main mb-1">
                    {activeTab === 'doctors' ? 'Contact Phone Number (Optional)' : 'Contact Phone Number (10 digits) *'}
                  </label>
                  <input
                    type="tel"
                    required={activeTab !== 'doctors'}
                    maxLength={10}
                    name="phone"
                    value={editFormData.phone || ''}
                    onChange={handleEditInputChange}
                    className={`w-full px-3.5 py-2 text-xs bg-surface-warm border rounded-xl focus:outline-none font-mono transition-colors ${
                      editPhoneConflict
                        ? 'border-rose-400 focus:border-rose-500 bg-rose-50/30'
                        : 'border-brandBorder-subtle focus:border-forest-500'
                    }`}
                  />
                  {editPhoneConflict && (
                    <p className="text-[11px] font-bold text-rose-600 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 flex-shrink-0" />
                      {editPhoneConflict}
                    </p>
                  )}
                </div>

                {/* Entity Specific Edit Fields */}
                {itemToEdit.entityType === 'doctors' && (
                  <div className="space-y-3 pt-2 border-t border-brandBorder-subtle">
                    <MultiSpecializationSelect
                      label="Specializations *"
                      selectedNames={editFormData.specializations}
                      availableSpecializations={allSpecializationsList}
                      onChange={(names) =>
                        setEditFormData((prev) => ({
                          ...prev,
                          specializations: names,
                          specialization: names.join(', '),
                        }))
                      }
                      onCreateSpecialization={async (name) => {
                        const createdSpec = await adminApi.createSpecialization(name);
                        if (createdSpec?.id) {
                          setSpecializations((prev) => [...prev, createdSpec]);
                        }
                        return createdSpec;
                      }}
                    />

                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">Qualifications</label>
                      <input
                        type="text"
                        name="qualifications"
                        value={editFormData.qualifications || ''}
                        onChange={handleEditInputChange}
                        className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">Reg Number</label>
                        <input
                          type="text"
                          name="registrationNumber"
                          value={editFormData.registrationNumber || ''}
                          onChange={handleEditInputChange}
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">Experience (Yrs)</label>
                        <input
                          type="number"
                          name="experienceYears"
                          value={editFormData.experienceYears || ''}
                          onChange={handleEditInputChange}
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">Consultation Fee (₹)</label>
                        <input
                          type="number"
                          name="consultationFee"
                          value={editFormData.consultationFee || ''}
                          onChange={handleEditInputChange}
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-bold"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {(itemToEdit.entityType === 'clinics' || itemToEdit.entityType === 'pharmacies') && (
                  <div className="space-y-3 pt-2 border-t border-brandBorder-subtle">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-semibold text-brandText-main">
                          Operational Service Location Hub
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsAddLocationModalOpen(true)}
                          className="text-[11px] font-bold text-forest-700 hover:text-forest-900 flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Add Location
                        </button>
                      </div>
                      <select
                        name="locationId"
                        value={editFormData.locationId || ''}
                        onChange={handleEditLocationSelect}
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-medium"
                      >
                        <option value="">-- Select Stored Operational Location Hub --</option>
                        {locations.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.area ? `${loc.area}, ` : ''}{loc.city} &bull; PIN: {loc.pincode} ({loc.state || 'WB'})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-brandText-main mb-1">Physical Address Line</label>
                      <input
                        type="text"
                        name="address"
                        value={editFormData.address || ''}
                        onChange={handleEditInputChange}
                        placeholder="Street / Building / Floor"
                        className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">City</label>
                        <input
                          type="text"
                          name="city"
                          value={editFormData.city || ''}
                          onChange={handleEditInputChange}
                          placeholder="e.g. Durgapur"
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">State</label>
                        <input
                          type="text"
                          name="state"
                          value={editFormData.state || ''}
                          onChange={handleEditInputChange}
                          placeholder="e.g. WB"
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">Pincode</label>
                        <input
                          type="text"
                          name="pincode"
                          value={editFormData.pincode || ''}
                          onChange={handleEditInputChange}
                          placeholder="713216"
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-medium font-mono"
                        />
                      </div>
                    </div>

                    {itemToEdit.entityType === 'pharmacies' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-brandText-main mb-1">
                            Drug License No.
                          </label>
                          <input
                            type="text"
                            name="licenseNumber"
                            value={editFormData.licenseNumber || ''}
                            onChange={handleEditInputChange}
                            placeholder="Optional"
                            className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-brandText-main mb-1">
                            GSTIN Number <span className="text-[10px] font-normal text-brandText-muted">(Optional)</span>
                          </label>
                          <input
                            type="text"
                            name="gstin"
                            value={editFormData.gstin || ''}
                            onChange={(e) =>
                              setEditFormData((prev) => ({ ...prev, gstin: e.target.value.toUpperCase() }))
                            }
                            placeholder="Optional"
                            maxLength={30}
                            className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono uppercase"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-brandText-main mb-1">
                            Pharmacist ID <span className="text-[10px] font-normal text-brandText-muted">(Optional)</span>
                          </label>
                          <input
                            type="text"
                            name="pharmacyCode"
                            value={editFormData.pharmacyCode || ''}
                            onChange={handleEditInputChange}
                            placeholder="Optional"
                            maxLength={60}
                            className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {itemToEdit.entityType === 'clinics' && (
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">
                          Available Chambers / Rooms
                        </label>
                        <input
                          type="text"
                          name="chamberCount"
                          value={editFormData.chamberCount || ''}
                          onChange={handleEditInputChange}
                          placeholder="e.g. 6 Chambers"
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-medium"
                        />
                      </div>
                    )}

                    {/* Active Facility Services (hasClinicService & hasMedicineService) */}
                    <div className="p-3.5 bg-forest-50/80 border border-forest-200/80 rounded-2xl space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-forest-800">
                        <Sliders className="w-3.5 h-3.5 text-forest-600" />
                        <span>Facility Services Configuration</span>
                      </div>
                      <p className="text-[11px] text-brandText-secondary">
                        Configure enabled services for this facility. A facility can offer both clinic chambers and medicine delivery simultaneously.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                        <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                          editFormData.hasClinicService ? 'bg-white border-forest-500 shadow-xs' : 'bg-surface-warm border-brandBorder-subtle'
                        }`}>
                          <input
                            type="checkbox"
                            name="hasClinicService"
                            checked={Boolean(editFormData.hasClinicService)}
                            onChange={(e) => setEditFormData((prev) => ({ ...prev, hasClinicService: e.target.checked }))}
                            className="mt-0.5 rounded text-forest-700 focus:ring-forest-500"
                          />
                          <div>
                            <span className="block text-xs font-bold text-forest-900">Clinic Access</span>
                            <span className="block text-[10px] text-brandText-muted">Doctor consultations & appointments</span>
                          </div>
                        </label>

                        <label className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                          editFormData.hasMedicineService ? 'bg-white border-forest-500 shadow-xs' : 'bg-surface-warm border-brandBorder-subtle'
                        }`}>
                          <input
                            type="checkbox"
                            name="hasMedicineService"
                            checked={Boolean(editFormData.hasMedicineService)}
                            onChange={(e) => setEditFormData((prev) => ({ ...prev, hasMedicineService: e.target.checked }))}
                            className="mt-0.5 rounded text-forest-700 focus:ring-forest-500"
                          />
                          <div>
                            <span className="block text-xs font-bold text-forest-900">Pharmacy Access</span>
                            <span className="block text-[10px] text-brandText-muted">Prescription upload & orders</span>
                          </div>
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* Featured on Home Page Toggle for Edit */}
                {(itemToEdit.entityType === 'pharmacies' || itemToEdit.entityType === 'clinics' || itemToEdit.entityType === 'doctors') && (
                  <div className="flex items-center justify-between p-3 bg-amber-50/60 border border-amber-200/60 rounded-xl">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-600 fill-amber-500" />
                      <div>
                        <span className="block text-xs font-bold text-amber-950">Show in Featured Section on Home Page</span>
                        <span className="block text-[10px] text-brandText-secondary">Show this profile in featured sections on the patient homepage</span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      name="isFeatured"
                      checked={Boolean(editFormData.isFeatured)}
                      onChange={(e) => setEditFormData((prev) => ({ ...prev, isFeatured: e.target.checked }))}
                      className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4"
                    />
                  </div>
                )}

                {itemToEdit.entityType === 'riders' && (
                  <div className="space-y-3 pt-2 border-t border-brandBorder-subtle">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">Vehicle Type</label>
                        <select
                          name="vehicleType"
                          value={editFormData.vehicleType || 'Motorcycle'}
                          onChange={handleEditInputChange}
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-medium"
                        >
                          <option value="Motorcycle">Motorcycle</option>
                          <option value="Scooter">Scooter</option>
                          <option value="EV Bike">EV Bike</option>
                          <option value="Bicycle">Bicycle</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">Vehicle Number</label>
                        <input
                          type="text"
                          name="vehicleNumber"
                          value={editFormData.vehicleNumber || ''}
                          onChange={handleEditInputChange}
                          placeholder="WB-40-1234"
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">Driving License No.</label>
                        <input
                          type="text"
                          name="licenseNo"
                          value={editFormData.licenseNo || ''}
                          onChange={handleEditInputChange}
                          placeholder="DL-WB-20230001234"
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-brandText-main mb-1">City / Zone</label>
                        <input
                          type="text"
                          name="city"
                          value={editFormData.city || ''}
                          onChange={handleEditInputChange}
                          placeholder="Durgapur"
                          className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {(itemToEdit.entityType === 'users' || itemToEdit.entityType === 'receptionists') && (
                  <div className="pt-2 border-t border-brandBorder-subtle">
                    <label className="block text-xs font-semibold text-brandText-main mb-1">Account Status</label>
                    <select
                      name="status"
                      value={editFormData.status || 'ACTIVE'}
                      onChange={handleEditInputChange}
                      className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-medium"
                    >
                      <option value="ACTIVE">ACTIVE (Normal Access)</option>
                      <option value="SUSPENDED">SUSPENDED (Temporarily Blocked)</option>
                      <option value="DEACTIVATED">DEACTIVATED (Account Disabled)</option>
                    </select>
                  </div>
                )}

                {/* Submit Actions */}
                <div className="pt-3 border-t border-brandBorder-subtle flex items-center justify-end gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditModalOpen(false)}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={isSubmitting}
                    disabled={isSubmitting}
                    className="font-bold shadow-card px-5"
                  >
                    Save Changes
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}



      {/* ============================================================== */}
      {/* MODAL: ADD NEW OPERATIONAL LOCATION (Requirement 1)           */}
      {/* ============================================================== */}
      {isAddLocationModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm transition-opacity"
            onClick={() => { setIsAddLocationModalOpen(false); setEditingLocation(null); }}
          />
          <div className="min-h-full flex items-center justify-center p-3 sm:p-4 text-center">
            <div className="w-full max-w-lg bg-surface-pure rounded-3xl p-6 sm:p-7 shadow-floating border border-brandBorder-subtle text-left relative overflow-hidden animate-scale-up my-6">
              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-brandBorder-subtle">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-forest-50 border border-forest-100 flex items-center justify-center text-forest-700">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-heading font-extrabold text-forest-800">
                      {editingLocation ? 'Edit Operational Location' : 'Add Operational Location'}
                    </h2>
                    <p className="text-xs text-brandText-secondary">
                      Create and activate delivery zone via <code>POST /locations</code>.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => { setIsAddLocationModalOpen(false); setEditingLocation(null); }}
                  className="p-2 text-brandText-secondary hover:text-forest-700 hover:bg-forest-50 rounded-full"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleLocationSubmit} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-brandText-main mb-1">
                      City Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={locationFormData.city}
                      onChange={(e) => setLocationFormData((prev) => ({ ...prev, city: e.target.value }))}
                      placeholder="e.g. Durgapur, Asansol, Kolkata"
                      className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-brandText-main mb-1">
                      Locality / Area Hub *
                    </label>
                    <input
                      type="text"
                      required
                      value={locationFormData.area}
                      onChange={(e) => setLocationFormData((prev) => ({ ...prev, area: e.target.value }))}
                      placeholder="e.g. City Centre, Benachity, B-Zone"
                      className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-semibold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-brandText-main mb-1">
                      State Code / Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={locationFormData.state}
                      onChange={(e) => setLocationFormData((prev) => ({ ...prev, state: e.target.value }))}
                      placeholder="e.g. WB"
                      className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-brandText-main mb-1">
                      Postal Pincode (6 digits) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      pattern="[0-9]{6}"
                      value={locationFormData.pincode}
                      onChange={(e) => setLocationFormData((prev) => ({ ...prev, pincode: e.target.value }))}
                      placeholder="e.g. 713216"
                      className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono font-bold"
                    />
                  </div>
                </div>

                <div className="p-3 bg-forest-50/70 border border-forest-100 rounded-2xl flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-forest-700 flex-shrink-0 mt-0.5" />
                  <p className="text-[11px] text-forest-900 leading-relaxed">
                    Once created, this location will automatically appear in the <strong>Add Clinic</strong> and <strong>Add Pharmacy</strong> dropdown lists, ensuring accurate zone matching.
                  </p>
                </div>

                <div className="pt-3 border-t border-brandBorder-subtle flex items-center justify-end gap-2.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => { setIsAddLocationModalOpen(false); setEditingLocation(null); }}
                    disabled={isSubmitting}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    isLoading={isSubmitting}
                    disabled={isSubmitting}
                    className="font-bold shadow-card px-5"
                  >
                    Save Location
                  </Button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: DELETE / REMOVE CONFIRMATION                            */}
      {/* ============================================================== */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div
            className="fixed inset-0 bg-forest-950/60 backdrop-blur-sm transition-opacity"
            onClick={() => setItemToDelete(null)}
          />
          <div className="min-h-full flex items-center justify-center p-4 text-center">
            <div className="w-full max-w-md bg-surface-pure rounded-3xl p-6 shadow-floating border border-rose-200 text-left relative overflow-hidden animate-scale-up">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 flex-shrink-0">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-base text-forest-900">
                    Confirm Removal
                  </h3>
                  <p className="text-xs text-brandText-secondary mt-1">
                    Are you sure you want to remove <strong className="text-rose-700">{itemToDelete.name}</strong>?
                    This will permanently revoke their access and deactivate the associated workspace credentials.
                  </p>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2.5 pt-3 border-t border-brandBorder-subtle">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setItemToDelete(null)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleDeleteConfirm}
                  isLoading={isSubmitting}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-4"
                >
                  Confirm Delete
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Super Admin Change Staff Password Modal */}
      {passwordTarget && (
        <div className="fixed inset-0 z-50 bg-forest-950/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-surface-pure rounded-3xl border border-brandBorder-subtle shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 bg-forest-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center text-amber-300">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-sm text-white">Change Staff Password</h3>
                  <p className="text-[11px] text-forest-200">{passwordTarget.roleLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isUpdatingPassword && setPasswordTarget(null)}
                className="p-1.5 rounded-lg text-forest-300 hover:text-white hover:bg-forest-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitStaffPassword} className="p-6 space-y-4">
              <div className="p-3 rounded-2xl bg-forest-50/70 border border-forest-100 text-xs space-y-0.5">
                <p className="font-bold text-forest-900">{passwordTarget.name}</p>
                {passwordTarget.phone && (
                  <p className="font-mono text-[11px] text-brandText-secondary">{passwordTarget.phone}</p>
                )}
                {passwordTarget.email && (
                  <p className="text-[11px] text-brandText-muted truncate">{passwordTarget.email}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-forest-800">
                  New Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type={showStaffPassword ? 'text' : 'password'}
                    value={newStaffPassword}
                    onChange={(e) => setNewStaffPassword(e.target.value)}
                    placeholder="Enter new password (min 6 chars)"
                    minLength={6}
                    required
                    autoFocus
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-brandBorder-subtle bg-white text-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowStaffPassword((s) => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-brandText-muted hover:text-forest-800"
                  >
                    {showStaffPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-forest-800">
                  Confirm New Password <span className="text-rose-500">*</span>
                </label>
                <input
                  type={showStaffPassword ? 'text' : 'password'}
                  value={confirmStaffPassword}
                  onChange={(e) => setConfirmStaffPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  minLength={6}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-white text-sm focus:outline-none focus:ring-2 focus:ring-forest-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isUpdatingPassword}
                  onClick={() => setPasswordTarget(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isUpdatingPassword}
                >
                  Update Password
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdminEntitiesPage;