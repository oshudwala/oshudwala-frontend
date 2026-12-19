import { useNavigate, useLocation } from 'react-router-dom';
import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  FileText,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Camera,
  ShieldCheck,
  RefreshCw,
  MapPin,
  ArrowRight,
  ArrowLeft,
  Check,
  Plus,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import { prescriptionService } from '../../services/prescriptionService';
import { userApi } from '../../services/api/user.api';
import { useAuth } from '../../context/AuthContext';
import { useLocation as useAppLocation } from '../../context/LocationContext';
import { useToast } from '../../context/ToastContext';
import { formatOrderAddress } from '../../utils/addressFormat';

const INITIAL_ADDRESS = {
  fullName: '',
  phone: '',
  line1: '',
  line2: '',
  area: '',
  landmark: '',
  city: '',
  state: 'West Bengal',
  pincode: '',
};

export const PrescriptionModal = ({ isOpen, onClose, selectedPharmacy = null }) => {
  const { addToast } = useToast();
  const { user, isAuthenticated } = useAuth();
  const { locations: serviceLocations = [] } = useAppLocation() || {};
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (isOpen && !isAuthenticated) {
      if (onClose) onClose();
      addToast('Please sign in to upload a prescription.', 'info');
      navigate('/login', { state: { from: location } });
    }
  }, [isOpen, isAuthenticated, onClose, navigate, location, addToast]);
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  const [step, setStep] = useState(1); // 1: Upload Rx & Notes, 2: Delivery Address & Submit
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [activeFileIndex, setActiveFileIndex] = useState(0);
  const [fileError, setFileError] = useState('');
  const [addressError, setAddressError] = useState('');
  const [patientNotes, setPatientNotes] = useState('');
  const [preferredPharmacyId, setPreferredPharmacyId] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isSuccess, setIsSuccess] = useState(false);
  const [uploadedResult, setUploadedResult] = useState(null);
  const [uploadNotice, setUploadNotice] = useState(null);

  // Address states for Step 2
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [isLoadingAddresses, setIsLoadingAddresses] = useState(false);
  const [addressMode, setAddressMode] = useState('manual'); // 'saved' | 'manual'
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [addressForm, setAddressForm] = useState(INITIAL_ADDRESS);

  // Preview manipulations
  const [zoomLevel, setZoomLevel] = useState(1);
  const [rotationDegree, setRotationDegree] = useState(0);

  const MAX_FILES = 10;
  const MAX_FILE_SIZE_MB = 10;
  const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];

  useEffect(() => {
    if (!isOpen) return;
    setPreferredPharmacyId(selectedPharmacy?.id || '');

    const baseName = user?.fullName || user?.name || '';
    const basePhone = user?.phone || '';
    setAddressForm((prev) => ({
      ...prev,
      fullName: prev.fullName || baseName,
      phone: prev.phone || basePhone,
    }));

    if (!isAuthenticated) {
      setSavedAddresses([]);
      setAddressMode('manual');
      return;
    }

    let cancelled = false;
    const loadAddresses = async () => {
      setIsLoadingAddresses(true);
      try {
        const list = await userApi.getAddresses();
        if (cancelled) return;
        const rows = Array.isArray(list) ? list : [];
        setSavedAddresses(rows);
        if (rows.length > 0) {
          const def = rows.find((a) => a.isDefault) || rows[0];
          setSelectedAddressId(def.id);
          setAddressMode('saved');
        } else {
          setAddressMode('manual');
        }
      } catch {
        if (!cancelled) {
          setSavedAddresses([]);
          setAddressMode('manual');
        }
      } finally {
        if (!cancelled) setIsLoadingAddresses(false);
      }
    };

    loadAddresses();
    return () => {
      cancelled = true;
    };
  }, [isOpen, isAuthenticated, user]);

  const handleFilesSelect = (incomingList) => {
    setFileError('');
    const list = Array.from(incomingList || []).filter(Boolean);
    if (list.length === 0) return;

    const errors = [];
    const additions = [];
    const existingKeys = new Set(
      selectedFiles.map((item) => `${item.file.name}-${item.file.size}-${item.file.lastModified}`)
    );

    for (const file of list) {
      if (selectedFiles.length + additions.length >= MAX_FILES) {
        errors.push(`Maximum ${MAX_FILES} prescription files allowed.`);
        break;
      }

      if (!ALLOWED_TYPES.includes(file.type)) {
        errors.push(`"${file.name}" skipped — only JPG, PNG, WEBP, or PDF files are allowed.`);
        continue;
      }

      if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        errors.push(`"${file.name}" exceeds ${MAX_FILE_SIZE_MB}MB limit.`);
        continue;
      }

      const dedupKey = `${file.name}-${file.size}-${file.lastModified}`;
      if (existingKeys.has(dedupKey)) continue;
      existingKeys.add(dedupKey);

      const isPdf = file.type === 'application/pdf';
      const previewUrl = !isPdf && file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
      additions.push({
        id: `${dedupKey}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl,
        isPdf,
      });
    }

    if (errors.length > 0) {
      setFileError(errors[0]);
    }

    if (additions.length > 0) {
      const nextIndex = selectedFiles.length;
      setSelectedFiles((prev) => [...prev, ...additions]);
      setActiveFileIndex(nextIndex);
      setZoomLevel(1);
      setRotationDegree(0);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesSelect(e.dataTransfer.files);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleRemoveSingleFile = (indexToRemove) => {
    setSelectedFiles((prev) => {
      const target = prev[indexToRemove];
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      setActiveFileIndex((cur) => {
        if (next.length === 0) return 0;
        if (cur >= next.length) return next.length - 1;
        if (indexToRemove < cur) return Math.max(0, cur - 1);
        return cur;
      });
      return next;
    });
    setFileError('');
    setZoomLevel(1);
    setRotationDegree(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleRemoveFile = () => {
    selectedFiles.forEach((item) => {
      if (item?.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setSelectedFiles([]);
    setActiveFileIndex(0);
    setFileError('');
    setZoomLevel(1);
    setRotationDegree(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const handleNextStep = () => {
    if (selectedFiles.length === 0) {
      setFileError('Please select at least one prescription document to upload.');
      return;
    }
    setFileError('');
    setAddressError('');
    setStep(2);
  };

  const resolveSelectedDeliveryAddress = () => {
    if (addressMode === 'saved' && selectedAddressId) {
      const found = savedAddresses.find((a) => a.id === selectedAddressId);
      if (found) {
        return {
          fullName: found.fullName || user?.fullName || '',
          phone: found.phone || user?.phone || '',
          line1: found.line1 || '',
          line2: found.line2 || '',
          area: found.area || found.line2 || '',
          landmark: found.landmark || '',
          city: found.city || '',
          state: found.state || 'West Bengal',
          pincode: found.pincode || '',
        };
      }
    }

    return {
      fullName: (addressForm.fullName || user?.fullName || '').trim(),
      phone: (addressForm.phone || user?.phone || '').replace(/[^0-9]/g, '').slice(-10),
      line1: addressForm.line1.trim(),
      line2: addressForm.line2.trim(),
      area: addressForm.area.trim(),
      landmark: addressForm.landmark.trim(),
      city: addressForm.city.trim(),
      state: addressForm.state.trim() || 'West Bengal',
      pincode: addressForm.pincode.replace(/[^0-9]/g, '').trim(),
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (step === 1) {
      handleNextStep();
      return;
    }

    if (selectedFiles.length === 0) {
      setStep(1);
      setFileError('Please select at least one prescription document to upload.');
      return;
    }

    const deliveryAddress = resolveSelectedDeliveryAddress();

    if (!deliveryAddress.line1) {
      setAddressError('Please enter the house / flat / street delivery address.');
      return;
    }
    if (!deliveryAddress.area && !deliveryAddress.city) {
      setAddressError('Please enter your delivery area or city.');
      return;
    }
    if (!deliveryAddress.city) {
      setAddressError('Please enter your delivery city.');
      return;
    }
    if (!deliveryAddress.pincode || deliveryAddress.pincode.length < 6) {
      setAddressError('Please enter a valid 6-digit delivery pincode.');
      return;
    }

    setAddressError('');
    setIsUploading(true);
    setUploadProgress(20);

    const interval = setInterval(() => {
      setUploadProgress((prev) => {
        if (prev >= 90) {
          clearInterval(interval);
          return 90;
        }
        return prev + 25;
      });
    }, 200);

    try {
      if (isAuthenticated && addressMode === 'manual' && saveToProfile) {
        try {
          await userApi.addAddress({
            label: 'Home',
            fullName: deliveryAddress.fullName || user?.fullName || 'Patient',
            phone: deliveryAddress.phone || user?.phone || '9000000000',
            line1: deliveryAddress.line1,
            line2: deliveryAddress.area || deliveryAddress.line2 || '',
            landmark: deliveryAddress.landmark || '',
            city: deliveryAddress.city,
            state: deliveryAddress.state || 'West Bengal',
            pincode: deliveryAddress.pincode,
            isDefault: savedAddresses.length === 0,
          });
        } catch {
          // Non-blocking: continue submitting prescription even if profile save skips
        }
      }

      const res = await prescriptionService.uploadPrescription({
        files: selectedFiles.map((item) => item.file),
        patientNotes,
        preferredPharmacyId,
        deliveryAddress,
      });

      clearInterval(interval);
      setUploadProgress(100);
      setIsSuccess(true);
      const rxObj = res?.prescription || res;
      setUploadedResult({
        ...rxObj,
        deliveryAddress: rxObj?.deliveryAddress || deliveryAddress,
      });
      addToast('Prescription uploaded with delivery address for pharmacist verification!', 'success');
    } catch (err) {
      clearInterval(interval);
      setUploadNotice({
        title: 'Upload Failed',
        message:
          err.message ||
          'We could not submit your prescription right now. Please sign in as a patient or try again.',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const resetModal = () => {
    handleRemoveFile();
    setStep(1);
    setPatientNotes('');
    setPreferredPharmacyId('');
    setAddressError('');
    setAddressForm({
      ...INITIAL_ADDRESS,
      fullName: user?.fullName || user?.name || '',
      phone: user?.phone || '',
    });
    setIsSuccess(false);
    setUploadedResult(null);
    setUploadNotice(null);
    setUploadProgress(0);
    onClose();
  };

  const submittedAddressText = uploadedResult
    ? formatOrderAddress(uploadedResult, '')
    : '';

  return (
    <Modal
      isOpen={isOpen}
      onClose={resetModal}
      title={
        uploadNotice
          ? 'Prescription Submission Notice'
          : isSuccess
          ? 'Prescription Submitted'
          : step === 1
          ? "Upload Doctor's Prescription"
          : 'Confirm Delivery Address'
      }
      subtitle={
        uploadNotice
          ? 'Please review the message below and try again'
          : isSuccess
          ? "Our registered 'A' grade pharmacist will review and dispense your order."
          : step === 1
          ? 'Step 1 of 2 — Attach your prescription image or PDF'
          : 'Step 2 of 2 — Where should your medicines be delivered?'
      }
      maxWidth="max-w-xl"
    >
      {uploadNotice ? (
        <div className="text-center py-4 space-y-4 animate-fade-in">
          <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto shadow-inner">
            <AlertCircle className="w-8 h-8" />
          </div>

          <div>
            <h4 className="font-heading font-bold text-forest-800 text-lg mt-1">
              {uploadNotice.title}
            </h4>
            <p className="text-xs text-brandText-secondary mt-1 max-w-md mx-auto leading-relaxed">
              {uploadNotice.message}
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row gap-3">
            <Button
              variant="primary"
              onClick={() => setUploadNotice(null)}
              className="flex-1"
            >
              Try Again
            </Button>
            <Button variant="outline" onClick={resetModal} className="flex-1">
              Close
            </Button>
          </div>
        </div>
      ) : isSuccess && uploadedResult ? (
        <div className="text-center py-4 space-y-4">
          <div className="w-16 h-16 bg-emerald-100 text-forest-700 rounded-full flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div>
            <h4 className="font-heading font-bold text-forest-800 text-lg">
              Prescription Queued for Review
            </h4>
            <p className="text-xs text-brandText-secondary mt-1">
              Prescription Reference:{' '}
              <span className="font-bold text-forest-700">
                {uploadedResult.prescriptionNumber || uploadedResult.id}
              </span>
            </p>
          </div>

          <div className="bg-forest-50 p-4 rounded-2xl border border-forest-100 text-left text-xs space-y-2 text-forest-900">
            <div className="flex justify-between gap-3">
              <span className="text-brandText-secondary shrink-0">Assigned Pharmacy:</span>
              <span className="font-semibold text-right">
                {uploadedResult.pharmacy?.name || uploadedResult.pharmacyName || 'Assigned Partner Pharmacy'}
              </span>
            </div>
            {submittedAddressText && (
              <div className="flex justify-between gap-3">
                <span className="text-brandText-secondary shrink-0">Delivery Address:</span>
                <span className="font-semibold text-right">{submittedAddressText}</span>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <span className="text-brandText-secondary">Estimated Review Time:</span>
              <span className="font-semibold text-emerald-700">10-15 Minutes</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-brandText-secondary">Verification Status:</span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                Pending Verification
              </span>
            </div>
          </div>

          <div className="p-3 bg-surface-warm border border-brandBorder-subtle rounded-xl flex items-center gap-2.5 text-xs text-brandText-secondary text-left">
            <ShieldCheck className="w-4 h-4 text-forest-600 flex-shrink-0" />
            <span>Our pharmacist will review your prescription and dispatch your order to the submitted address.</span>
          </div>

          <div className="pt-2 flex gap-3">
            <Button variant="secondary" onClick={resetModal} className="flex-1">
              Upload Another
            </Button>
            <Button variant="primary" onClick={resetModal} className="flex-1">
              Done
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 2-Step Progress Indicator */}
          <div className="flex items-center gap-2 p-2 bg-surface-warm border border-brandBorder-subtle rounded-2xl text-[11px] font-bold">
            <div
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl transition-colors ${
                step === 1
                  ? 'bg-forest-800 text-white'
                  : 'bg-emerald-50 text-emerald-800'
              }`}
            >
              {step > 1 ? <Check className="w-3.5 h-3.5" /> : <span>1.</span>}
              <span>Prescription</span>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-brandText-muted shrink-0" />
            <div
              className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl transition-colors ${
                step === 2
                  ? 'bg-forest-800 text-white'
                  : 'text-brandText-muted'
              }`}
            >
              <span>2.</span>
              <span>Delivery Address</span>
            </div>
          </div>

          {step === 1 ? (
            <>
              {/* File Upload Zone (Supports Multiple Images / PDFs) */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                className="hidden"
                onChange={(e) => {
                  handleFilesSelect(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  handleFilesSelect(e.target.files);
                  e.target.value = '';
                }}
              />

              {selectedFiles.length === 0 ? (
                <div
                  onDrop={handleDrop}
                  onDragOver={handleDragOver}
                  onClick={() => fileInputRef.current?.click()}
                  className="border-2 border-dashed border-forest-200 hover:border-forest-500 rounded-3xl p-7 text-center bg-forest-50/40 hover:bg-forest-50/80 transition-all cursor-pointer group"
                >
                  <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-forest-100 text-forest-700 flex items-center justify-center group-hover:scale-110 transition-transform shadow-subtle">
                    <Upload className="w-7 h-7" />
                  </div>

                  <h4 className="font-heading font-bold text-forest-800 text-sm mb-1">
                    Drag &amp; drop prescriptions here or <span className="text-forest-600 underline">Browse Multiple Files</span>
                  </h4>
                  <p className="text-xs text-brandText-secondary mb-4">
                    Supports up to {MAX_FILES} files • JPG, PNG, WEBP, or PDF (max {MAX_FILE_SIZE_MB}MB each)
                  </p>

                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        cameraInputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-surface-pure border border-brandBorder-subtle hover:border-forest-500 text-forest-800 shadow-sm transition-all"
                    >
                      <Camera className="w-3.5 h-3.5 text-forest-600" />
                      Use Camera
                    </button>
                  </div>
                </div>
              ) : (() => {
                const activeItem = selectedFiles[activeFileIndex] || selectedFiles[0];
                return (
                  <div
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    className="space-y-3"
                  >
                    {/* Multi-file bar with Add More & Count */}
                    <div className="p-2.5 bg-surface-warm rounded-2xl border border-brandBorder-subtle flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded-lg bg-forest-800 text-white text-[11px] font-bold">
                          {selectedFiles.length} {selectedFiles.length === 1 ? 'File' : 'Files'}
                        </span>
                        <span className="text-xs font-bold text-forest-900 truncate max-w-[180px]">
                          {activeItem?.file?.name}
                        </span>
                        {activeItem?.file && (
                          <span className="text-[10px] text-brandText-secondary shrink-0">
                            ({(activeItem.file.size / (1024 * 1024)).toFixed(2)} MB)
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {selectedFiles.length < MAX_FILES && (
                          <>
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-forest-700 hover:bg-forest-800 text-white text-[11px] font-bold transition-colors"
                            >
                              <Plus className="w-3 h-3" />
                              Add More
                            </button>
                            <button
                              type="button"
                              onClick={() => cameraInputRef.current?.click()}
                              className="p-1.5 rounded-lg text-forest-700 hover:bg-forest-100 transition-colors border border-brandBorder-subtle bg-white"
                              title="Capture another photo"
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={handleRemoveFile}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Remove all files"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Visual Preview Box with Left / Right Arrows when > 1 file */}
                    <div className="relative border border-brandBorder-subtle rounded-2xl overflow-hidden bg-slate-900/5 h-52 flex items-center justify-center">
                      {activeItem?.previewUrl ? (
                        <div
                          className="transition-transform duration-200"
                          style={{
                            transform: `scale(${zoomLevel}) rotate(${rotationDegree}deg)`,
                            maxWidth: '100%',
                            maxHeight: '100%',
                          }}
                        >
                          <img
                            src={activeItem.previewUrl}
                            alt={`Prescription preview ${activeFileIndex + 1}`}
                            className="max-h-48 object-contain rounded-lg shadow-sm"
                          />
                        </div>
                      ) : (
                        <div className="p-6 text-center">
                          <FileText className="w-10 h-10 text-forest-600 mx-auto mb-2" />
                          <p className="text-xs font-semibold text-forest-800">
                            {activeItem?.file?.name || 'PDF Document Ready'}
                          </p>
                          <p className="text-[11px] text-brandText-secondary">
                            PDF document ready for pharmacist verification.
                          </p>
                        </div>
                      )}

                      {selectedFiles.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setZoomLevel(1);
                              setRotationDegree(0);
                              setActiveFileIndex((prev) => (prev - 1 + selectedFiles.length) % selectedFiles.length);
                            }}
                            className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-surface-pure/95 border border-brandBorder-subtle text-forest-900 shadow-md flex items-center justify-center hover:bg-forest-50 transition-colors"
                            aria-label="Previous prescription file"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setZoomLevel(1);
                              setRotationDegree(0);
                              setActiveFileIndex((prev) => (prev + 1) % selectedFiles.length);
                            }}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-surface-pure/95 border border-brandBorder-subtle text-forest-900 shadow-md flex items-center justify-center hover:bg-forest-50 transition-colors"
                            aria-label="Next prescription file"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </>
                      )}

                      {activeItem?.previewUrl && (
                        <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1 bg-surface-pure/90 backdrop-blur-md px-2 py-1 rounded-full shadow-subtle border border-brandBorder-subtle text-xs">
                          <button
                            type="button"
                            onClick={() => setZoomLevel((z) => Math.min(z + 0.25, 2.5))}
                            className="p-1 text-brandText-secondary hover:text-forest-700"
                            title="Zoom In"
                          >
                            <ZoomIn className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setZoomLevel((z) => Math.max(z - 0.25, 0.75))}
                            className="p-1 text-brandText-secondary hover:text-forest-700"
                            title="Zoom Out"
                          >
                            <ZoomOut className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRotationDegree((r) => (r + 90) % 360)}
                            className="p-1 text-brandText-secondary hover:text-forest-700"
                            title="Rotate"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Thumbnail / File selector strip */}
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {selectedFiles.map((item, idx) => {
                        const isActive = idx === activeFileIndex;
                        return (
                          <div
                            key={item.id}
                            onClick={() => {
                              setActiveFileIndex(idx);
                              setZoomLevel(1);
                              setRotationDegree(0);
                            }}
                            className={`group relative flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer shrink-0 transition-all ${
                              isActive
                                ? 'bg-forest-50 border-forest-600 text-forest-900 ring-1 ring-forest-600/20'
                                : 'bg-surface-warm border-brandBorder-subtle text-brandText-secondary hover:border-forest-300'
                            }`}
                          >
                            {item.previewUrl ? (
                              <img
                                src={item.previewUrl}
                                alt=""
                                className="w-6 h-6 rounded object-cover border border-forest-100 shrink-0"
                              />
                            ) : (
                              <FileText className="w-4 h-4 text-forest-700 shrink-0" />
                            )}
                            <span className="truncate max-w-[95px]">
                              {idx + 1}. {item.file.name}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveSingleFile(idx);
                              }}
                              className="text-brandText-muted hover:text-rose-600 p-0.5"
                              title="Remove file"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {fileError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{fileError}</span>
                </div>
              )}

              {/* Patient Notes */}
              <div>
                <label className="block text-xs font-semibold text-brandText-main mb-1.5">
                  Special Instructions / Notes for Pharmacist
                </label>
                <textarea
                  rows={2}
                  value={patientNotes}
                  onChange={(e) => setPatientNotes(e.target.value)}
                  placeholder="e.g. Call before dispatch, generic alternatives acceptable, deliver after 6 PM..."
                  className="w-full px-3.5 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 text-brandText-main"
                />
              </div>

              {/* Step 1 Action Buttons: Cancel & Next */}
              <div className="flex items-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={resetModal}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  rightIcon={ArrowRight}
                  onClick={handleNextStep}
                  disabled={selectedFiles.length === 0}
                  className="flex-1"
                >
                  Next
                </Button>
              </div>
            </>
          ) : (
            /* STEP 2: DELIVERY ADDRESS & SUBMIT */
            <div className="space-y-3.5 animate-fade-in">
              {/* Attached files summary bar */}
              <div className="px-3 py-2 bg-forest-50/70 border border-forest-100 rounded-xl flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-forest-700 shrink-0" />
                  <span className="font-semibold text-forest-900 truncate">
                    {selectedFiles.length === 1
                      ? selectedFiles[0]?.file?.name
                      : `${selectedFiles.length} prescription files attached`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-[11px] font-bold text-forest-700 hover:underline shrink-0"
                >
                  Change Files
                </button>
              </div>

              {/* Mode toggle when saved addresses exist */}
              {!isLoadingAddresses && savedAddresses.length > 0 && (
                <div className="flex gap-2 p-1 bg-surface-warm border border-brandBorder-subtle rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setAddressMode('saved');
                      setAddressError('');
                    }}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold transition-colors ${
                      addressMode === 'saved'
                        ? 'bg-forest-800 text-white'
                        : 'text-brandText-secondary hover:text-forest-800'
                    }`}
                  >
                    Saved Addresses ({savedAddresses.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddressMode('manual');
                      setAddressError('');
                    }}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold transition-colors inline-flex items-center justify-center gap-1 ${
                      addressMode === 'manual'
                        ? 'bg-forest-800 text-white'
                        : 'text-brandText-secondary hover:text-forest-800'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Address
                  </button>
                </div>
              )}

              {addressMode === 'saved' && savedAddresses.length > 0 ? (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {savedAddresses.map((addr) => {
                    const isSelected = selectedAddressId === addr.id;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => {
                          setSelectedAddressId(addr.id);
                          setAddressError('');
                        }}
                        className={`w-full text-left p-3 rounded-2xl border transition-all ${
                          isSelected
                            ? 'bg-forest-50 border-forest-600 ring-1 ring-forest-600/20'
                            : 'bg-surface-warm border-brandBorder-subtle hover:border-forest-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-forest-700" />
                            <span className="text-xs font-bold text-forest-900">
                              {addr.label || 'Delivery Address'} — {addr.fullName || user?.fullName}
                            </span>
                          </div>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-forest-700 text-white flex items-center justify-center">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-brandText-secondary leading-snug">
                          {formatOrderAddress(addr, '')}
                        </p>
                        {addr.phone && (
                          <p className="text-[10px] font-mono text-forest-700 mt-1">
                            Phone: {addr.phone}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-brandText-main mb-1">
                        Recipient Name
                      </label>
                      <input
                        type="text"
                        value={addressForm.fullName}
                        onChange={(e) => setAddressForm({ ...addressForm, fullName: e.target.value })}
                        placeholder="Full name"
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-brandText-main mb-1">
                        Mobile Number
                      </label>
                      <input
                        type="tel"
                        maxLength={10}
                        value={addressForm.phone}
                        onChange={(e) =>
                          setAddressForm({
                            ...addressForm,
                            phone: e.target.value.replace(/[^0-9]/g, ''),
                          })
                        }
                        placeholder="10-digit mobile"
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-brandText-main mb-1">
                      House / Flat / Street Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={addressForm.line1}
                      onChange={(e) => setAddressForm({ ...addressForm, line1: e.target.value })}
                      placeholder="e.g. Flat 3B, 14 Park Street"
                      className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-brandText-main mb-1">
                        Area / Locality *
                      </label>
                      <input
                        type="text"
                        required
                        value={addressForm.area}
                        onChange={(e) => setAddressForm({ ...addressForm, area: e.target.value })}
                        placeholder="e.g. City Centre, Salt Lake"
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-brandText-main mb-1">
                        Landmark (Optional)
                      </label>
                      <input
                        type="text"
                        value={addressForm.landmark}
                        onChange={(e) => setAddressForm({ ...addressForm, landmark: e.target.value })}
                        placeholder="Near hospital / metro"
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-brandText-main mb-1">
                      Select Service Location *
                    </label>
                    <select
                      required
                      value={
                        serviceLocations.find(
                          (l) => l.city === addressForm.city && l.pincode === addressForm.pincode
                        )?.id || ''
                      }
                      onChange={(e) => {
                        const chosen = serviceLocations.find((l) => String(l.id) === String(e.target.value));
                        if (!chosen) return;
                        setAddressForm((prev) => ({
                          ...prev,
                          area: chosen.area || prev.area || '',
                          city: chosen.city || '',
                          state: chosen.state || '',
                          pincode: chosen.pincode || '',
                        }));
                      }}
                      className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-medium"
                    >
                      <option value="">-- Choose available service area --</option>
                      {serviceLocations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.label || `${loc.area ? loc.area + ', ' : ''}${loc.city}`} ({loc.pincode})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-brandText-main mb-1">
                        City / District *
                      </label>
                      <input
                        type="text"
                        required
                        readOnly
                        value={addressForm.city}
                        placeholder="Auto-filled"
                        className="w-full px-3 py-2 text-xs bg-forest-50/60 border border-brandBorder-subtle rounded-xl text-brandText-secondary cursor-not-allowed"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-brandText-main mb-1">
                        State *
                      </label>
                      <input
                        type="text"
                        required
                        readOnly
                        value={addressForm.state}
                        placeholder="West Bengal"
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-brandText-main mb-1">
                        Pincode *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={addressForm.pincode}
                        onChange={(e) =>
                          setAddressForm({
                            ...addressForm,
                            pincode: e.target.value.replace(/[^0-9]/g, ''),
                          })
                        }
                        placeholder="6-digit PIN"
                        className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500 font-mono"
                      />
                    </div>
                  </div>

                  {isAuthenticated && (
                    <label className="flex items-center gap-2 text-[11px] text-brandText-secondary cursor-pointer select-none pt-0.5">
                      <input
                        type="checkbox"
                        checked={saveToProfile}
                        onChange={(e) => setSaveToProfile(e.target.checked)}
                        className="rounded border-brandBorder-subtle text-forest-700 focus:ring-forest-500"
                      />
                      <span>Save this address to my account for future orders</span>
                    </label>
                  )}
                </div>
              )}

              {addressError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{addressError}</span>
                </div>
              )}

              {isUploading && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-forest-700 font-semibold">
                    <span>Encrypting & Uploading...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-forest-100 rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-forest-600 h-full transition-all duration-300 rounded-full"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Step 2 Action Buttons: Back & Submit Prescription */}
              <div className="flex items-center gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  leftIcon={ArrowLeft}
                  onClick={() => {
                    setAddressError('');
                    setStep(1);
                  }}
                  disabled={isUploading}
                  className="flex-1"
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  isLoading={isUploading}
                  className="flex-1"
                >
                  Submit Prescription
                </Button>
              </div>
            </div>
          )}
        </form>
      )}
    </Modal>
  );
};

export default PrescriptionModal;
