import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  Stethoscope,
  User,
  Phone,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Building2,
  Ticket,
  Printer,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  FileText,
  Loader2,
} from 'lucide-react';
import { doctorService } from '../services/doctorService';
import { doctorApi } from '../services/api/doctor.api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import Button from '../components/common/Button';

export const BookAppointmentPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();
  const { t, isBengali } = useLanguage();

  const doctorParam = searchParams.get('doctor') || searchParams.get('doctorId');
  const clinicParam = searchParams.get('clinic') || searchParams.get('clinicId');
  const chamberParam = searchParams.get('chamber') || searchParams.get('pharmacyDoctorId');

  const [loadingDoc, setLoadingDoc] = useState(true);
  const [doctor, setDoctor] = useState(null);
  const [selectedChamber, setSelectedChamber] = useState(null);

  // Available dates based on doctor schedule
  const [selectedDate, setSelectedDate] = useState('');
  
  // Real slots from backend
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);

  // Patient form fields
  const [patientName, setPatientName] = useState(user?.name || user?.fullName || '');
  const [patientPhone, setPatientPhone] = useState(user?.phone || '');
  const [patientAge, setPatientAge] = useState('');
  const [patientGender, setPatientGender] = useState('Male');
  const [reason, setReason] = useState('General Consultation');
  const [medicalNotes, setMedicalNotes] = useState('');

  // Booking state
  const [submitting, setSubmitting] = useState(false);
  const [bookingConfirmed, setBookingConfirmed] = useState(null);

  // Load Doctor & Chamber details
  useEffect(() => {
    let isMounted = true;
    const fetchDoc = async () => {
      if (!doctorParam) {
        setLoadingDoc(false);
        return;
      }
      setLoadingDoc(true);
      try {
        const res = await doctorService.getDoctorById(doctorParam);
        if (res?.doctor && isMounted) {
          const doc = res.doctor;
          setDoctor(doc);

          const chambers = doc.chambers || [];
          let target = null;
          if (chamberParam) {
            target = chambers.find((c) => c.id === chamberParam);
          }
          if (!target && clinicParam) {
            target = chambers.find((c) => c.pharmacyId === clinicParam);
          }
          if (!target && chambers.length > 0) {
            target = chambers[0];
          }
          setSelectedChamber(target);
        }
      } catch (err) {
        console.warn('Failed to load doctor for booking:', err);
      } finally {
        if (isMounted) setLoadingDoc(false);
      }
    };

    fetchDoc();
    return () => {
      isMounted = false;
    };
  }, [doctorParam, clinicParam, chamberParam]);

  // Compute available dates matching doctor's chamber schedule (next 14 days)
  const availableDates = useMemo(() => {
    const dates = [];
    const schedules = selectedChamber?.schedules || [];
    const scheduledDays = new Set(schedules.map((s) => s.dayOfWeek));
    const hasSpecificDays = scheduledDays.size > 0;

    const today = new Date();
    for (let i = 0; i < 14; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const dayOfWeek = d.getDay(); // 0: Sun, 1: Mon, ...
      const isAvailable = !hasSpecificDays || scheduledDays.has(dayOfWeek);

      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;

      const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
      const monthName = d.toLocaleDateString('en-US', { month: 'short' });

      dates.push({
        dateStr,
        dayName,
        dayNumber: d.getDate(),
        monthName,
        isAvailable,
        fullDate: d,
        isToday: i === 0,
      });
    }

    return dates;
  }, [selectedChamber]);

  // Set default selected date once dates are computed
  useEffect(() => {
    if (!selectedDate && availableDates.length > 0) {
      const firstAvailable = availableDates.find((d) => d.isAvailable) || availableDates[0];
      setSelectedDate(firstAvailable.dateStr);
    }
  }, [availableDates, selectedDate]);

  // Fetch real slots whenever selected chamber or date changes
  useEffect(() => {
    let isMounted = true;
    const fetchSlotsForDate = async () => {
      if (!selectedChamber?.id || !selectedDate) {
        setSlots([]);
        return;
      }

      setLoadingSlots(true);
      setSelectedSlot(null);
      try {
        const res = await doctorApi.getDoctorSlots(selectedChamber.id, {
          date: selectedDate,
        });
        const slotList = Array.isArray(res) ? res : (res?.slots || []);
        if (isMounted) {
          setSlots(slotList);
          // If available slots exist, pre-select the first open one
          const firstOpen = slotList.find((s) => s.status === 'OPEN' && (s.availableCapacity > 0 || s.capacity > (s.bookedCount || 0)));
          if (firstOpen) {
            setSelectedSlot(firstOpen);
          }
        }
      } catch (err) {
        console.warn('Real slots fetch error:', err.message);
        if (isMounted) setSlots([]);
      } finally {
        if (isMounted) setLoadingSlots(false);
      }
    };

    fetchSlotsForDate();
    return () => {
      isMounted = false;
    };
  }, [selectedChamber?.id, selectedDate]);

  // Handle booking form submission
  const handleSubmitBooking = async (e) => {
    e.preventDefault();

    if (!doctor) {
      addToast('Doctor details not loaded.', 'error');
      return;
    }
    if (!selectedChamber) {
      addToast('Please select a chamber location.', 'warning');
      return;
    }
    if (!selectedDate) {
      addToast('Please select an appointment date.', 'warning');
      return;
    }
    if (!patientName.trim()) {
      addToast('Please enter the patient name.', 'warning');
      return;
    }
    if (!patientPhone.trim() || patientPhone.trim().length < 10) {
      addToast('Please provide a valid 10-digit mobile number.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const bookingData = {
        doctorId: doctor.id,
        pharmacyDoctorId: selectedChamber.id,
        clinicId: selectedChamber.pharmacyId,
        slotId: selectedSlot?.id || undefined,
        date: selectedDate,
        slotDate: selectedDate,
        slotTime: selectedSlot?.startTimeFormatted || selectedSlot?.slotTime || '05:00 PM',
        startMinute: selectedSlot?.startMinute,
        endMinute: selectedSlot?.endMinute,
        patientName: patientName.trim(),
        patientPhone: patientPhone.trim(),
        reason: `${reason}${patientAge ? ` (Age: ${patientAge}, ${patientGender})` : ''}`,
        notes: medicalNotes.trim(),
      };

      const result = await doctorService.bookAppointment(bookingData);

      const confirmedObj = {
        id: result?.id || `APT-${Date.now().toString().slice(-6)}`,
        tokenNumber: result?.tokenNumber || result?.token || `OPD-${Math.floor(10 + Math.random() * 40)}`,
        currentServingToken: result?.currentServingToken || 'OPD-05',
        date: selectedDate,
        slotTime: selectedSlot?.startTimeFormatted || selectedSlot?.slotTime || '05:00 PM',
        doctorName: doctor.name || doctor.fullName,
        doctorSpecialization: doctor.specialization || doctor.specialty || 'Chamber Specialist',
        clinicName: selectedChamber.clinicName || 'Partner Clinic Chamber',
        clinicAddress: selectedChamber.address || 'Kolkata, West Bengal',
        fee: selectedChamber.fee || '₹500',
        patientName: patientName.trim(),
        patientPhone: patientPhone.trim(),
        estimatedWait: '15-20 mins',
      };

      // Also persist to local backup for seamless offline/fallback preview
      try {
        const existing = JSON.parse(localStorage.getItem('oshud_appointments') || '[]');
        localStorage.setItem('oshud_appointments', JSON.stringify([confirmedObj, ...existing]));
      } catch {}

      setBookingConfirmed(confirmedObj);
      addToast('Appointment booked and queue token generated successfully!', 'success');
    } catch (err) {
      console.error('Booking submission failed:', err);
      addToast(err?.response?.data?.message || err?.message || 'Failed to book appointment. Please try again.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // 1. Loading Skeleton
  if (loadingDoc) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="h-6 w-32 bg-forest-100/60 rounded-xl animate-pulse" />
        <div className="bg-surface-pure rounded-3xl p-8 border border-brandBorder-subtle shadow-subtle space-y-6 animate-pulse">
          <div className="flex flex-col sm:flex-row gap-6 items-start">
            <div className="w-24 h-24 rounded-2xl bg-forest-100/70" />
            <div className="space-y-3 flex-1">
              <div className="h-6 w-48 bg-forest-100/80 rounded-lg" />
              <div className="h-4 w-32 bg-forest-100/60 rounded-lg" />
              <div className="h-4 w-64 bg-forest-100/50 rounded-lg" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Doctor Not Found
  if (!doctor) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <Stethoscope className="w-12 h-12 text-forest-500 mx-auto" />
        <h2 className="text-xl font-heading font-bold text-forest-800">
          Doctor Not Found
        </h2>
        <p className="text-xs text-brandText-secondary">
          The requested doctor profile could not be located. Please browse our verified specialists.
        </p>
        <Button variant="primary" size="sm" onClick={() => navigate('/appointments')}>
          Explore Doctors
        </Button>
      </div>
    );
  }

  // 3. Booking Confirmed Success Screen
  if (bookingConfirmed) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-fade-in">
        {/* Success Banner */}
        <div className="bg-emerald-500 text-white p-6 sm:p-8 rounded-3xl shadow-card text-center space-y-3">
          <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto backdrop-blur-sm">
            <CheckCircle2 className="w-10 h-10 text-white" />
          </div>
          <h1 className="font-heading font-extrabold text-2xl sm:text-3xl">
            Appointment Confirmed!
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100 max-w-md mx-auto">
            Your live queue token has been generated. Show this token or your registered phone number at the chamber reception desk upon arrival.
          </p>
        </div>

        {/* Live Token Ticket */}
        <div className="bg-surface-pure rounded-3xl border border-brandBorder-subtle shadow-card overflow-hidden">
          {/* Top Token Highlight Bar */}
          <div className="p-6 bg-gradient-to-r from-forest-800 to-forest-900 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-300">
                Live Queue Token
              </span>
              <p className="text-4xl sm:text-5xl font-heading font-black tracking-tight mt-1 text-white">
                {bookingConfirmed.tokenNumber}
              </p>
            </div>
            <div className="text-right sm:text-right bg-white/10 px-4 py-2.5 rounded-2xl backdrop-blur-sm border border-white/10">
              <span className="text-[10px] uppercase font-bold tracking-wider text-forest-200 block">
                Estimated Queue Wait
              </span>
              <span className="font-heading font-bold text-base text-emerald-300">
                {bookingConfirmed.estimatedWait}
              </span>
            </div>
          </div>

          {/* Details Body */}
          <div className="p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
              <div className="space-y-1">
                <span className="text-brandText-secondary block font-medium">Doctor</span>
                <p className="font-heading font-bold text-forest-900 text-sm">
                  Dr. {bookingConfirmed.doctorName}
                </p>
                <p className="text-forest-700 font-semibold">{bookingConfirmed.doctorSpecialization}</p>
              </div>

              <div className="space-y-1">
                <span className="text-brandText-secondary block font-medium">Visiting Chamber</span>
                <p className="font-heading font-bold text-forest-900 text-sm">
                  {bookingConfirmed.clinicName}
                </p>
                <p className="text-brandText-secondary">{bookingConfirmed.clinicAddress}</p>
              </div>

              <div className="space-y-1">
                <span className="text-brandText-secondary block font-medium">Date & Slot</span>
                <p className="font-heading font-bold text-forest-900 text-sm">
                  {bookingConfirmed.date}
                </p>
                <p className="text-emerald-700 font-semibold">{bookingConfirmed.slotTime}</p>
              </div>

              <div className="space-y-1">
                <span className="text-brandText-secondary block font-medium">Patient Details</span>
                <p className="font-heading font-bold text-forest-900 text-sm">
                  {bookingConfirmed.patientName}
                </p>
                <p className="text-brandText-secondary">{bookingConfirmed.patientPhone}</p>
              </div>
            </div>

            {/* Fee Note */}
            <div className="p-4 rounded-2xl bg-forest-50 border border-forest-200 flex items-center justify-between">
              <div>
                <span className="text-[11px] font-bold text-forest-800 block">
                  Consultation Fee: {bookingConfirmed.fee}
                </span>
                <span className="text-[10px] text-brandText-secondary">
                  No online advance payment required. Pay directly at clinic counter.
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-forest-700 bg-surface-pure px-3 py-1 rounded-xl border border-forest-200">
                Ref: {bookingConfirmed.id}
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Button
                variant="primary"
                size="md"
                onClick={() => navigate('/appointments?tab=my-appointments')}
                className="flex-1 font-bold shadow-sm"
              >
                View in My Appointments
              </Button>
              <Button
                variant="outline"
                size="md"
                leftIcon={Printer}
                onClick={handlePrint}
                className="font-bold"
              >
                Print Token
              </Button>
              <Button
                variant="ghost"
                size="md"
                onClick={() => {
                  setBookingConfirmed(null);
                  navigate('/appointments');
                }}
                className="font-bold"
              >
                Done
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const chambers = doctor.chambers || [];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 animate-fade-in">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs text-brandText-secondary">
        <Link
          to={`/doctors/${doctor.id}`}
          className="flex items-center gap-1 font-semibold text-forest-700 hover:text-forest-900 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Doctor Profile</span>
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-brandBorder-subtle" />
        <span className="text-forest-900 font-bold">Book Chamber Appointment</span>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column (Chamber, Real Date & Time Slots, Patient Form) - 7 cols */}
        <div className="lg:col-span-7 space-y-6">
          {/* Chamber Selection */}
          <div className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-subtle space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-extrabold text-base text-forest-800 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-forest-600" />
                <span>1. Select Visiting Chamber</span>
              </h2>
              {chambers.length > 1 && (
                <span className="text-[11px] font-bold text-forest-600 bg-forest-50 px-2 py-0.5 rounded-full border border-forest-200">
                  {chambers.length} Locations Available
                </span>
              )}
            </div>

            {chambers.length === 0 ? (
              <p className="text-xs text-brandText-secondary italic">
                No active chambers currently registered for this doctor.
              </p>
            ) : chambers.length === 1 ? (
              /* Single Chamber Readout */
              <div className="p-4 rounded-2xl bg-forest-50/70 border border-forest-200 text-xs space-y-1">
                <p className="font-heading font-bold text-forest-900 text-sm">
                  {chambers[0].clinicName}
                </p>
                <p className="text-brandText-secondary flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 text-forest-600 flex-shrink-0 mt-0.5" />
                  <span>{chambers[0].address}</span>
                </p>
              </div>
            ) : (
              /* Multiple Chambers Selector */
              <div className="grid grid-cols-1 gap-2.5">
                {chambers.map((ch) => {
                  const isSelected = selectedChamber?.id === ch.id;
                  return (
                    <div
                      key={ch.id}
                      onClick={() => setSelectedChamber(ch)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer text-left flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'border-forest-600 bg-forest-50/90 shadow-xs ring-1 ring-forest-500'
                          : 'border-brandBorder-subtle bg-surface-warm hover:border-forest-300'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <p className={`font-heading font-bold text-xs sm:text-sm ${isSelected ? 'text-forest-900' : 'text-forest-800'}`}>
                          {ch.clinicName}
                        </p>
                        <p className="text-[11px] text-brandText-secondary truncate flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-forest-600 flex-shrink-0" />
                          <span>{ch.address}</span>
                        </p>
                      </div>
                      <span className="font-heading font-extrabold text-xs text-forest-800 flex-shrink-0">
                        {ch.fee}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Date Selector (Real schedule matching) */}
          <div className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-subtle space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-extrabold text-base text-forest-800 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-forest-600" />
                <span>2. Select Appointment Date</span>
              </h2>
              <span className="text-[10px] text-brandText-secondary font-medium">
                Live doctor schedule
              </span>
            </div>

            {/* Horizontal Scrollable Date Pills */}
            <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-2 pt-1">
              {availableDates.map((d) => {
                const isSelected = selectedDate === d.dateStr;
                return (
                  <button
                    key={d.dateStr}
                    type="button"
                    disabled={!d.isAvailable}
                    onClick={() => setSelectedDate(d.dateStr)}
                    className={`flex-shrink-0 w-16 py-3 rounded-2xl flex flex-col items-center justify-center transition-all ${
                      isSelected
                        ? 'bg-forest-700 text-white shadow-card scale-105'
                        : d.isAvailable
                        ? 'bg-forest-50/80 hover:bg-forest-100 text-forest-900 border border-forest-200/80'
                        : 'bg-slate-50 text-slate-400 border border-slate-200/50 cursor-not-allowed opacity-50'
                    }`}
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider">
                      {d.dayName}
                    </span>
                    <span className="text-lg font-heading font-black mt-0.5">
                      {d.dayNumber}
                    </span>
                    <span className="text-[10px] font-medium opacity-80">
                      {d.monthName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Real Backend Time Slots */}
          <div className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-subtle space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-extrabold text-base text-forest-800 flex items-center gap-2">
                <Clock className="w-4 h-4 text-forest-600" />
                <span>3. Available Time Slots</span>
              </h2>
              {loadingSlots && (
                <div className="flex items-center gap-1.5 text-xs text-forest-600 font-bold">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Fetching slots...</span>
                </div>
              )}
            </div>

            {loadingSlots ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-14 rounded-2xl bg-forest-50/70 animate-pulse border border-forest-100" />
                ))}
              </div>
            ) : slots.length === 0 ? (
              <div className="p-6 rounded-2xl bg-surface-warm border border-brandBorder-subtle text-center space-y-2">
                <Clock className="w-8 h-8 text-forest-400 mx-auto" />
                <p className="text-xs font-heading font-bold text-forest-800">
                  No open slots found for this date
                </p>
                <p className="text-[11px] text-brandText-secondary max-w-xs mx-auto">
                  Please pick another scheduled day from the calendar above or contact the clinic reception.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {slots.map((slot) => {
                  const isSelected = selectedSlot?.id === slot.id || selectedSlot?.startMinute === slot.startMinute;
                  const isBooked = slot.status !== 'OPEN' || slot.availableCapacity === 0;

                  return (
                    <button
                      key={slot.id || `${slot.startMinute}-${slot.endMinute}`}
                      type="button"
                      disabled={isBooked}
                      onClick={() => setSelectedSlot(slot)}
                      className={`p-3 rounded-2xl border text-center transition-all flex flex-col items-center justify-center space-y-0.5 ${
                        isSelected
                          ? 'bg-forest-700 text-white border-forest-700 shadow-sm ring-1 ring-forest-600 scale-[1.02]'
                          : isBooked
                          ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                          : 'bg-surface-warm text-forest-900 border-brandBorder-subtle hover:border-forest-400 hover:bg-forest-50/50'
                      }`}
                    >
                      <span className={`text-xs font-heading font-bold ${isSelected ? 'text-white' : 'text-forest-900'}`}>
                        {slot.startTimeFormatted || slot.slotTime}
                      </span>
                      <span className={`text-[10px] font-semibold ${isSelected ? 'text-emerald-200' : isBooked ? 'text-rose-500' : 'text-forest-600'}`}>
                        {isBooked ? 'Booked' : `${slot.availableCapacity || 1} Open`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Patient Details Form */}
          <form onSubmit={handleSubmitBooking} className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-subtle space-y-5">
            <h2 className="font-heading font-extrabold text-base text-forest-800 flex items-center gap-2">
              <User className="w-4 h-4 text-forest-600" />
              <span>4. Patient Details</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold text-forest-800 uppercase tracking-wider mb-1.5">
                  Patient Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Ghosh"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-warm text-xs text-brandText-main focus:outline-none focus:border-forest-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-forest-800 uppercase tracking-wider mb-1.5">
                  Mobile Number (10 Digits) *
                </label>
                <input
                  type="tel"
                  required
                  maxLength={10}
                  placeholder="e.g. 9876543210"
                  value={patientPhone}
                  onChange={(e) => setPatientPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-warm text-xs text-brandText-main focus:outline-none focus:border-forest-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-forest-800 uppercase tracking-wider mb-1.5">
                  Age (Optional)
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  placeholder="e.g. 35"
                  value={patientAge}
                  onChange={(e) => setPatientAge(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-warm text-xs text-brandText-main focus:outline-none focus:border-forest-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-forest-800 uppercase tracking-wider mb-1.5">
                  Gender
                </label>
                <select
                  value={patientGender}
                  onChange={(e) => setPatientGender(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-warm text-xs text-brandText-main focus:outline-none focus:border-forest-500"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-forest-800 uppercase tracking-wider mb-1.5">
                Reason / Symptoms for Consultation
              </label>
              <input
                type="text"
                placeholder="e.g. Fever & cough for 3 days, regular checkup"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-warm text-xs text-brandText-main focus:outline-none focus:border-forest-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-forest-800 uppercase tracking-wider mb-1.5">
                Additional Notes or Prior Prescriptions (Optional)
              </label>
              <textarea
                rows={2}
                placeholder="Mention any existing allergies, chronic medications, or medical background..."
                value={medicalNotes}
                onChange={(e) => setMedicalNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-warm text-xs text-brandText-main focus:outline-none focus:border-forest-500 resize-none"
              />
            </div>
          </form>
        </div>

        {/* Right Column (Doctor & Chamber Summary + Confirmation Button) - 5 cols */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
          <div className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-card space-y-5">
            <h3 className="font-heading font-extrabold text-base text-forest-800 pb-3 border-b border-brandBorder-light">
              Booking Summary
            </h3>

            {/* Doctor Info */}
            <div className="flex gap-4 items-center">
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-forest-50 border border-forest-200 flex-shrink-0">
                {doctor.image ? (
                  <img
                    src={doctor.image}
                    alt={doctor.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-forest-700">
                    <Stethoscope className="w-7 h-7" />
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <h4 className="font-heading font-bold text-sm sm:text-base text-forest-900 truncate">
                  Dr. {doctor.name}
                </h4>
                <p className="text-xs text-forest-600 font-semibold truncate">
                  {doctor.specialization || doctor.specialty}
                </p>
                <p className="text-[11px] text-brandText-secondary truncate">
                  {doctor.qualifications || doctor.degree || 'MBBS'}
                </p>
              </div>
            </div>

            {/* Selected Chamber Breakdown */}
            {selectedChamber && (
              <div className="p-3.5 rounded-2xl bg-forest-50/70 border border-forest-200 space-y-1.5 text-xs">
                <span className="text-[10px] uppercase font-bold text-forest-700 tracking-wider flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-forest-600" />
                  <span>Visiting Chamber</span>
                </span>
                <p className="font-heading font-bold text-forest-900">
                  {selectedChamber.clinicName}
                </p>
                <p className="text-[11px] text-brandText-secondary">
                  {selectedChamber.address}
                </p>
              </div>
            )}

            {/* Selected Date & Time Slot Breakdown */}
            <div className="space-y-2 text-xs border-t border-brandBorder-light pt-3">
              <div className="flex justify-between items-center">
                <span className="text-brandText-secondary flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-forest-600" />
                  <span>Date:</span>
                </span>
                <span className="font-heading font-bold text-forest-900">
                  {selectedDate || 'Not selected'}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-brandText-secondary flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-forest-600" />
                  <span>Time Slot:</span>
                </span>
                <span className="font-heading font-bold text-forest-900">
                  {selectedSlot?.startTimeFormatted || selectedSlot?.slotTime || 'Pick a slot'}
                </span>
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-brandBorder-light">
                <span className="text-brandText-secondary font-medium">Consultation Fee:</span>
                <span className="font-heading font-black text-forest-800 text-base">
                  {selectedChamber?.fee || '₹500'}
                </span>
              </div>
            </div>

            {/* Guaranteed Queue Token Badge */}
            <div className="p-3 rounded-2xl bg-surface-warm border border-brandBorder-subtle flex items-start gap-2.5 text-[11px] text-brandText-secondary">
              <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Zero Advance Payment:</strong> Pay consultation fee at clinic counter. Real-time token issued instantly.
              </span>
            </div>

            {/* Confirm CTA */}
            <Button
              variant="primary"
              size="lg"
              loading={submitting}
              disabled={submitting || !selectedChamber || !selectedDate || !selectedSlot}
              onClick={handleSubmitBooking}
              className="w-full font-bold shadow-card"
            >
              Confirm & Generate Token
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookAppointmentPage;
