import apiClient from "../services/api/client";
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { Calendar,
  MapPin,
  Stethoscope,
  User,
  ArrowLeft,
  CheckCircle2,
  Building2,
  Ticket,
  Printer,
  ChevronRight,
  ShieldCheck,
  Loader2,
  Users,
  Radio, Clock } from "lucide-react";
import { doctorService } from '../services/doctorService';
import { doctorApi } from '../services/api/doctor.api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLanguage } from '../context/LanguageContext';
import Button from '../components/common/Button';

export const BookAppointmentPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, refreshUserProfile } = useAuth();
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
  const [chamberSchedules, setChamberSchedules] = useState([]);
  const autoAdvancedRef = React.useRef(null);

  // Silent backend slot (for booking API) + Live Serial Queue state
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [daySessions, setDaySessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [liveQueue, setLiveQueue] = useState(null);

  // Patient form fields
  const [patientName, setPatientName] = useState(user?.name || user?.fullName || '');
  const [patientPhone, setPatientPhone] = useState(user?.phone || '');
  const [patientAge, setPatientAge] = useState('');
  const [patientGender, setPatientGender] = useState('Male');
  const [reason, setReason] = useState('');
  const [medicalNotes, setMedicalNotes] = useState('');

  useEffect(() => {
    if (!user) return;
    setPatientName((prev) => prev || user.fullName || user.name || '');
    setPatientPhone((prev) => prev || user.phone || '');
    const pp = user.patientProfile || {};
    const derivedAge =
      user.age != null
        ? String(user.age)
        : pp.dateOfBirth
        ? (() => {
            const d = new Date(pp.dateOfBirth);
            if (Number.isNaN(d.getTime())) return '';
            const a = new Date().getUTCFullYear() - d.getUTCFullYear();
            return a >= 0 && a <= 120 ? String(a) : '';
          })()
        : '';
    if (derivedAge) setPatientAge((prev) => prev || derivedAge);
    const rawGender = String(user.gender || pp.gender || '').trim().toUpperCase();
    if (rawGender === 'FEMALE') setPatientGender((prev) => (prev === 'Male' ? 'Female' : prev));
    else if (rawGender === 'OTHER') setPatientGender((prev) => (prev === 'Male' ? 'Other' : prev));
    const savedNotes = user.visitNotes || pp.medicalNotes || user.medicalNotes || '';
    if (savedNotes) setMedicalNotes((prev) => prev || savedNotes);
  }, [user]);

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

  // Compute available dates matching doctor's chamber schedule (next 14 days, all recurrence rules)
  const availableDates = useMemo(() => {
    const dates = [];
    const rawPool =
      chamberSchedules.length > 0 ? chamberSchedules : selectedChamber?.schedules || [];
    const schedules = Array.isArray(rawPool)
      ? rawPool.filter((s) => s?.isActive !== false)
      : [];
    const hasSpecificRules = schedules.length > 0;
    const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const nowParts = new Date()
      .toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
      })
      .split(':');
    const nowIstMins = Number(nowParts[0] || 0) * 60 + Number(nowParts[1] || 0);

    const today = new Date();
    for (let i = 0; i < 30; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const dateStr = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const [yy, mm, dd] = dateStr.split('-').map(Number);
      const utcObj = new Date(Date.UTC(yy, mm - 1, dd));
      const dayOfWeek = utcObj.getUTCDay();
      const wom = Math.ceil(dd / 7);

      let isAvailable = true;
      if (hasSpecificRules) {
        const matched = schedules.filter((s) => {
          if (s.validFrom && String(s.validFrom).slice(0, 10) > dateStr) return false;
          if (s.validTo && String(s.validTo).slice(0, 10) < dateStr) return false;
          if (s.recurrenceType === 'DAILY') return true;
          if (s.recurrenceType === 'SPECIFIC_DATE') {
            return String(s.specificDate || '').slice(0, 10) === dateStr;
          }
          if (s.recurrenceType === 'MONTHLY_WEEK_DAY') {
            return Number(s.dayOfWeek) === dayOfWeek && Number(s.weekOfMonth) === wom;
          }
          return Number(s.dayOfWeek) === dayOfWeek;
        });
        isAvailable =
          dateStr === todayIst
            ? matched.some((s) => s.endMinute == null || Number(s.endMinute) > nowIstMins)
            : matched.length > 0;
      }

      const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
      const monthName = d.toLocaleDateString('en-US', { month: 'short' });

      dates.push({
        dateStr,
        dayName,
        dayNumber: dd,
        monthName,
        isAvailable,
        fullDate: d,
        isToday: dateStr === todayIst,
      });
    }

    return dates;
  }, [selectedChamber, chamberSchedules]);

  // Set default selected date once dates are computed
  useEffect(() => {
    if (!selectedDate && availableDates.length > 0) {
      const firstAvailable = availableDates.find((d) => d.isAvailable) || availableDates[0];
      setSelectedDate(firstAvailable.dateStr);
    }
  }, [availableDates, selectedDate]);

  const DEFAULT_SLOT_CAPACITY = 25;

  const effectiveChamberSchedules = useMemo(() => {
    const rawPool =
      chamberSchedules.length > 0 ? chamberSchedules : selectedChamber?.schedules || [];
    return Array.isArray(rawPool) ? rawPool.filter((s) => s?.isActive !== false) : [];
  }, [chamberSchedules, selectedChamber]);

  const hasScheduleRules = effectiveChamberSchedules.length > 0;

  const slotsCountRef = React.useRef(0);
  const schedulesRef = React.useRef([]);
  const availableDatesRef = React.useRef([]);
  const chamberSchedulesPropRef = React.useRef([]);
  const fetchSeqRef = React.useRef(0);

  slotsCountRef.current = slots.length;
  schedulesRef.current = effectiveChamberSchedules;
  availableDatesRef.current = availableDates;
  chamberSchedulesPropRef.current = selectedChamber?.schedules || [];

  const resolveScheduleCapacity = useCallback((s) => {
    const cap = Number(s?.slotCapacity || 0);
    const dur = Number(s?.slotDurationMinutes || 0);
    if (!Number.isFinite(cap) || cap <= 0) return DEFAULT_SLOT_CAPACITY;
    // Legacy schedules stored schema default 1 for full-session windows without explicit slot assignment
    if (cap === 1 && dur >= 60) return DEFAULT_SLOT_CAPACITY;
    return cap;
  }, []);

  const resolveSlotCapacity = useCallback(
    (s, schedulePool, daySlotCount) => {
      if (!s) return 0;
      const pool = schedulePool ?? schedulesRef.current;
      const count = daySlotCount ?? slotsCountRef.current;
      const rawCap = Number(s.capacity || 0);
      const matched = (Array.isArray(pool) ? pool : []).filter(
        (r) =>
          r?.isActive !== false &&
          Number(s.startMinute) >= Number(r.startMinute) &&
          Number(s.endMinute) <= Number(r.endMinute)
      );
      const ruleCap = matched.reduce((mx, r) => Math.max(mx, resolveScheduleCapacity(r)), 0);
      if (ruleCap > rawCap) return ruleCap;
      if (
        rawCap <= 1 &&
        Number(count) <= 1 &&
        Number(s.endMinute || 0) - Number(s.startMinute || 0) >= 60
      ) {
        return DEFAULT_SLOT_CAPACITY;
      }
      return rawCap > 0 ? rawCap : DEFAULT_SLOT_CAPACITY;
    },
    [resolveScheduleCapacity]
  );

  const getRemainingSeats = useCallback(
    (s, schedulePool, daySlotCount) => {
      if (!s) return 0;
      const pool = schedulePool ?? schedulesRef.current;
      const count = daySlotCount ?? slotsCountRef.current;
      const effCap = resolveSlotCapacity(s, pool, count);
      const rawCap = Number(s.capacity || 0);
      const booked = Math.max(0, Number(s.bookedCount || 0));
      if (effCap > rawCap) {
        return Math.max(0, effCap - booked);
      }
      return s.availableCapacity != null
        ? Math.max(0, Number(s.availableCapacity))
        : Math.max(0, effCap - booked);
    },
    [resolveSlotCapacity]
  );

  const isSlotBookable = useCallback(
    (s, dateIso, schedulePool, daySlotCount) => {
      if (!s || s.status !== 'OPEN') return false;
      const pool = schedulePool ?? schedulesRef.current;
      const count = daySlotCount ?? slotsCountRef.current;
      if (getRemainingSeats(s, pool, count) <= 0) return false;
      const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      if (dateIso === todayIst && s.endMinute != null) {
        const parts = new Date()
          .toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false, hour: '2-digit', minute: '2-digit' })
          .split(':');
        const nowMins = Number(parts[0] || 0) * 60 + Number(parts[1] || 0);
        if (Number(s.endMinute) <= nowMins) return false;
      }
      return true;
    },
    [getRemainingSeats]
  );

  // Fetch queue + pick open backend slots up to assigned capacity
  const fetchQueueAndSlot = useCallback(async (showSpinner = false) => {
    const chamberId = selectedChamber?.id;
    if (!chamberId || !selectedDate) {
      setSlots([]);
      setLiveQueue(null);
      setLoadingSlots(false);
      return;
    }

    const reqId = ++fetchSeqRef.current;
    if (showSpinner) setLoadingSlots(true);
    try {
      const [slotsRes, queueRes, schRes] = await Promise.all([
        doctorApi.getDoctorSlots(chamberId, { date: selectedDate }).catch(() => []),
        doctorApi.getLiveQueue(chamberId, selectedDate).catch(() => null),
        apiClient.get(`/schedules/pharmacy-doctor/${chamberId}`).catch(() => null),
      ]);
      if (reqId !== fetchSeqRef.current) return;

      const slotList = Array.isArray(slotsRes) ? slotsRes : (slotsRes?.slots || []);
      const rawSchPayload = schRes?.data?.data ?? schRes?.data ?? schRes;
      const rawSchedules = Array.isArray(rawSchPayload)
        ? rawSchPayload
        : (rawSchPayload?.schedules || rawSchPayload?.items || []);
      const activeSchPool =
        rawSchedules.length > 0 ? rawSchedules : chamberSchedulesPropRef.current;
      if (rawSchedules.length > 0) {
        setChamberSchedules((prev) => {
          const sameLen = prev.length === rawSchedules.length;
          const sameIds = sameLen && prev.every((p, idx) => p.id === rawSchedules[idx]?.id && p.slotCapacity === rawSchedules[idx]?.slotCapacity);
          return sameIds ? prev : rawSchedules;
        });
      }

      const todayIst = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      if (
        autoAdvancedRef.current !== chamberId &&
        selectedDate === todayIst &&
        slotList.length > 0 &&
        !slotList.some((s) => isSlotBookable(s, selectedDate, activeSchPool, slotList.length))
      ) {
        const nextOpenDate = availableDatesRef.current.find((d) => !d.isToday && d.isAvailable);
        if (nextOpenDate) {
          autoAdvancedRef.current = chamberId;
          setSelectedDate(nextOpenDate.dateStr);
          return;
        }
      }

      setSlots(slotList);
      const rawExceptions = Array.isArray(rawSchPayload?.exceptions) ? rawSchPayload.exceptions : [];
      const queueActiveCount = Array.isArray(queueRes?.appointments)
        ? queueRes.appointments.filter((a) => a.status !== 'CANCELLED' && Number(a.tokenNumber) > 0).length
        : 0;
      const [yy, mm, dd] = selectedDate.split('-').map(Number);
      const dObj = new Date(Date.UTC(yy, mm - 1, dd));
      const dow = dObj.getUTCDay();
      const wom = Math.ceil(dd / 7);
      const fmt12 = (min) => {
        const h = Math.floor(min / 60);
        const m = min % 60;
        return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
      };
      const isLeaveDay = rawExceptions.some(
        (ex) => ex?.type === 'LEAVE' && String(ex.exceptionDate || '').slice(0, 10) === selectedDate
      );
      const matchedSessions = isLeaveDay
        ? []
        : activeSchPool
            .filter((s) => {
              if (s.isActive === false) return false;
              if (s.validFrom && String(s.validFrom).slice(0, 10) > selectedDate) return false;
              if (s.validTo && String(s.validTo).slice(0, 10) < selectedDate) return false;
              if (s.recurrenceType === 'DAILY') return true;
              if (s.recurrenceType === 'SPECIFIC_DATE') return String(s.specificDate || '').slice(0, 10) === selectedDate;
              if (s.recurrenceType === 'MONTHLY_WEEK_DAY') return Number(s.dayOfWeek) === dow && Number(s.weekOfMonth) === wom;
              return Number(s.dayOfWeek) === dow;
            })
            .sort((a, b) => (a.startMinute || 0) - (b.startMinute || 0))
            .map((s) => {
              const sessSlots = slotList.filter(
                (sl) => Number(sl.startMinute) >= Number(s.startMinute) && Number(sl.startMinute) < Number(s.endMinute)
              );
              const fallbackDur = Number(s.slotDurationMinutes || 0);
              const fallbackSpan = Math.max(5, Number(s.endMinute || 0) - Number(s.startMinute || 0));
              const fallbackWindows =
                fallbackDur > 0 && fallbackDur < 60 ? Math.max(1, Math.floor(fallbackSpan / fallbackDur)) : 1;
              const fallbackSeats = fallbackWindows * resolveScheduleCapacity(s);
              const totalSeats =
                sessSlots.length > 0
                  ? sessSlots.reduce((acc, sl) => acc + resolveSlotCapacity(sl, activeSchPool, slotList.length), 0)
                  : fallbackSeats;
              const openSeats =
                sessSlots.length > 0
                  ? sessSlots.reduce(
                      (acc, sl) =>
                        acc + (isSlotBookable(sl, selectedDate, activeSchPool, slotList.length) ? getRemainingSeats(sl, activeSchPool, slotList.length) : 0),
                      0
                    )
                  : Math.max(0, totalSeats - queueActiveCount);
              return {
                id: s.id,
                startMinute: s.startMinute,
                endMinute: s.endMinute,
                startTime: fmt12(s.startMinute),
                endTime: fmt12(s.endMinute),
                label: `${fmt12(s.startMinute)} – ${fmt12(s.endMinute)}`,
                feePaise: s.consultationFeePaise != null ? Number(s.consultationFeePaise) : null,
                totalSeats,
                openSeats,
              };
            });

      setDaySessions(matchedSessions);
      const initialSess = matchedSessions.find((sess) => sess.openSeats > 0) || matchedSessions[0] || null;
      setSelectedSession(initialSess);

      const matchedSlot =
        (initialSess &&
          slotList.find(
            (s) =>
              isSlotBookable(s, selectedDate, activeSchPool, slotList.length) &&
              Number(s.startMinute) >= Number(initialSess.startMinute) &&
              Number(s.startMinute) < Number(initialSess.endMinute)
          )) ||
        (matchedSessions.length === 0
          ? slotList.find((s) => isSlotBookable(s, selectedDate, activeSchPool, slotList.length))
          : null) ||
        null;
      setSelectedSlot(matchedSlot);
      setLiveQueue(queueRes || null);
    } catch (err) {
      console.warn('Queue fetch error:', err.message);
    } finally {
      if (showSpinner && reqId === fetchSeqRef.current) setLoadingSlots(false);
    }
  }, [selectedChamber?.id, selectedDate, isSlotBookable, getRemainingSeats, resolveScheduleCapacity, resolveSlotCapacity]);

  useEffect(() => {
    fetchQueueAndSlot(true);

    // Real-time WebSocket auto-update without page refresh
    const handleLiveUpdate = (e) => {
      const detail = e?.detail;
      if (
        !detail?.pharmacyDoctorId ||
        detail.pharmacyDoctorId === selectedChamber?.id
      ) {
        fetchQueueAndSlot(false);
      }
    };

    window.addEventListener('oshud_queue_updated', handleLiveUpdate);
    const poll = setInterval(() => fetchQueueAndSlot(false), 15000);
    return () => {
      window.removeEventListener('oshud_queue_updated', handleLiveUpdate);
      clearInterval(poll);
    };
  }, [fetchQueueAndSlot, selectedChamber?.id]);

  // Derived serial numbers from live backend queue
  const activeAppointments = useMemo(() => {
    const list = liveQueue?.appointments || [];
    return list.filter((a) => a.status !== 'CANCELLED' && Number(a.tokenNumber) > 0);
  }, [liveQueue]);

  const waitingCount = useMemo(
    () => activeAppointments.filter((a) => a.status === 'BOOKED' || a.status === 'CHECKED_IN').length,
    [activeAppointments]
  );

  const nextSerialNumber = useMemo(() => {
    if (liveQueue && typeof liveQueue.lastTokenIssued === 'number') {
      return liveQueue.lastTokenIssued + 1;
    }
    return activeAppointments.length + 1;
  }, [liveQueue, activeAppointments]);

  const currentServingToken = liveQueue?.currentTokenNumber || null;

  const canBookOpenFallback =
    slots.length === 0 &&
    liveQueue?.status !== 'CLOSED' &&
    (daySessions.length > 0
      ? daySessions.some((sess) => Number(sess.openSeats || 0) > 0)
      : !hasScheduleRules && activeAppointments.length < DEFAULT_SLOT_CAPACITY);

  const resolvedConsultationFee = useMemo(() => {
    const slotPaise =
      selectedSlot?.consultationFeePaise != null
        ? Number(selectedSlot.consultationFeePaise)
        : selectedSession?.feePaise != null
        ? Number(selectedSession.feePaise)
        : null;
    if (slotPaise != null && Number.isFinite(slotPaise)) {
      return `₹${Math.round(slotPaise / 100)}`;
    }
    return selectedChamber?.fee || '₹500';
  }, [selectedSlot, selectedSession, selectedChamber]);

  // Handle booking form submission
  const handleSubmitBooking = async (e) => {
    e.preventDefault();

    if (!doctor) {
      addToast('Doctor details not loaded.', 'error');
      return;
    }
    if (
      doctor.isAvailable === false ||
      ['SUSPENDED', 'DEACTIVATED', 'INACTIVE'].includes(doctor.status)
    ) {
      addToast('This doctor is currently unavailable for appointments.', 'warning');
      return;
    }
    if (!selectedChamber) {
      addToast('Please select a chamber location.', 'warning');
      return;
    }
    if (selectedChamber.isUnavailable || selectedChamber.dutyStatus === 'OFFLINE') {
      addToast('This doctor is currently unavailable at the selected clinic. Please choose another clinic.', 'warning');
      return;
    }
    if (!selectedDate) {
      addToast('Please select an appointment date.', 'warning');
      return;
    }
    if (slots.length > 0 && !selectedSlot) {
      addToast('All slots for this date are full or ended. Please choose another date.', 'warning');
      return;
    }
    if (slots.length === 0 && !canBookOpenFallback) {
      addToast('No open consultation schedule or slots left for this date. Please choose another date.', 'warning');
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
    if (!reason.trim()) {
      addToast('Please enter the reason or symptoms for consultation.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      const slotHasRawCapacity =
        selectedSlot?.id &&
        Number(selectedSlot.capacity || 0) > Number(selectedSlot.bookedCount || 0);

      const bookingData = {
        doctorId: doctor.id,
        pharmacyDoctorId: selectedChamber.id,
        clinicId: selectedChamber.pharmacyId,
        ...(slotHasRawCapacity ? { slotId: selectedSlot.id } : {}),
        date: selectedDate,
        slotDate: selectedDate,
        slotTime: selectedSession?.label || 'Live Serial Queue',
        ...(selectedSlot?.startMinute != null || selectedSession?.startMinute != null
          ? { startMinute: selectedSlot?.startMinute ?? selectedSession?.startMinute }
          : {}),
        ...(selectedSlot?.endMinute != null || selectedSession?.endMinute != null
          ? { endMinute: selectedSlot?.endMinute ?? selectedSession?.endMinute }
          : {}),
        patientName: patientName.trim(),
        patientPhone: patientPhone.trim(),
        patientAge: patientAge.trim() ? Number(patientAge.trim()) : undefined,
        patientGender: patientGender || undefined,
        reason: `${selectedSession ? `[${selectedSession.label}] ` : ''}${reason.trim()}`,
        visitNotes: medicalNotes.trim() || undefined,
        notes: medicalNotes.trim() || undefined,
      };

      const result = await doctorService.bookAppointment(bookingData);
      refreshUserProfile?.().catch(() => {});
      const assignedToken = result?.tokenNumber ?? result?.token ?? nextSerialNumber;

      const confirmedObj = {
        id: result?.id || `APT-${Date.now().toString().slice(-6)}`,
        tokenNumber: `#${assignedToken}`,
        currentServingToken: currentServingToken ? `#${currentServingToken}` : 'Starting soon',
        date: selectedDate,
        slotTime: selectedSession?.label || 'Live Serial Queue',
        doctorName: doctor.name || doctor.fullName,
        doctorSpecialization: doctor.specialization || doctor.specialty || 'Chamber Specialist',
        clinicName: selectedChamber.clinicName || 'Partner Clinic Chamber',
        clinicAddress: selectedChamber.address || 'West Bengal',
        fee: resolvedConsultationFee,
        patientName: patientName.trim(),
        patientPhone: patientPhone.trim(),
        estimatedWait: waitingCount > 0 ? `~${waitingCount * 10} mins` : 'Next in line',
      };

      try {
        const existing = JSON.parse(localStorage.getItem('oshud_appointments') || '[]');
        localStorage.setItem('oshud_appointments', JSON.stringify([confirmedObj, ...existing]));
      } catch {}

      setBookingConfirmed(confirmedObj);
      addToast(`Booked! Your Live Serial Token is #${assignedToken}`, 'success');
      fetchQueueAndSlot(false);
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

  // 2b. Doctor Currently Unavailable Screen (only when ALL clinics are unavailable or doctor is inactive)
  const allChambersUnavailable =
    Array.isArray(doctor.chambers) && doctor.chambers.length > 0
      ? doctor.chambers.every((ch) => ch.isUnavailable || ch.dutyStatus === 'OFFLINE')
      : Boolean(doctor.dutyStatus === 'OFFLINE' || doctor.isUnavailable);
  const isDoctorUnavailable =
    allChambersUnavailable ||
    doctor.isAvailable === false ||
    ['SUSPENDED', 'DEACTIVATED', 'INACTIVE'].includes(doctor.status);

  if (isDoctorUnavailable) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-5 animate-fade-in">
        <div className="bg-surface-pure rounded-3xl p-8 border border-rose-200 shadow-card space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600">
            <Stethoscope className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-block px-3 py-1 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold uppercase tracking-wider">
              Currently Unavailable
            </span>
            <h2 className="text-xl font-heading font-extrabold text-forest-900">
              {doctor.name || doctor.fullName || 'Doctor'} is Currently Unavailable
            </h2>
            {doctor.specialization && (
              <p className="text-xs font-semibold text-forest-700">{doctor.specialization}</p>
            )}
          </div>
          <p className="text-xs text-brandText-secondary leading-relaxed">
            This doctor is currently not accepting new appointments. Please check back later or explore other available specialists.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
            <Button variant="outline" size="sm" onClick={() => navigate(-1)} className="w-full sm:w-auto">
              Go Back
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate('/appointments')} className="w-full sm:w-auto">
              Explore Available Doctors
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Booking Confirmed Success Screen
  if (bookingConfirmed) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-fade-in">
        <div className="bg-emerald-500 text-white p-6 sm:p-8 rounded-3xl shadow-card text-center space-y-3">
          <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto backdrop-blur-sm">
            <CheckCircle2 className="w-10 h-10 text-white" />
          </div>
          <h1 className="font-heading font-extrabold text-2xl sm:text-3xl">
            Appointment Confirmed!
          </h1>
          <p className="text-xs sm:text-sm text-emerald-100 max-w-md mx-auto">
            Your live serial queue token has been generated. You will receive instant notifications as the queue moves.
          </p>
        </div>

        <div className="bg-surface-pure rounded-3xl border border-brandBorder-subtle shadow-card overflow-hidden">
          <div className="p-6 bg-gradient-to-r from-forest-800 to-forest-900 text-white flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-300">
                Live Serial Token
              </span>
              <p className="text-4xl sm:text-5xl font-heading font-black tracking-tight mt-1 text-white">
                {bookingConfirmed.tokenNumber}
              </p>
            </div>
            <div className="text-right bg-white/10 px-4 py-2.5 rounded-2xl backdrop-blur-sm border border-white/10">
              <span className="text-[10px] uppercase font-bold tracking-wider text-forest-200 block">
                Estimated Queue Wait
              </span>
              <span className="font-heading font-bold text-base text-emerald-300">
                {bookingConfirmed.estimatedWait}
              </span>
            </div>
          </div>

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
                <span className="text-brandText-secondary block font-medium">Date & Queue</span>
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
        <span className="text-forest-900 font-bold">Book Serial Queue Token</span>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column - 7 cols */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Chamber Selection */}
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

          {/* 2. Date Selector */}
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

          {/* 3. Live Serial Queue Status & Slot Capacity */}
          {(daySessions.length > 0 || slots.length > 0 || !hasScheduleRules) && (
            <div className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-subtle space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-forest-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-700" />
                  <span>Select Consultation Time Slot ({selectedDate})</span>
                </h2>
                <span className="text-[11px] font-semibold text-brandText-secondary">
                  {(() => {
                    if (slots.length > 0) {
                      const total = slots.reduce((sum, s) => sum + resolveSlotCapacity(s), 0);
                      const open = slots.reduce(
                        (sum, s) => sum + (isSlotBookable(s, selectedDate) ? getRemainingSeats(s) : 0),
                        0
                      );
                      return `${open} of ${total} slots available`;
                    }
                    if (daySessions.length > 0) {
                      const total = daySessions.reduce((sum, sess) => sum + Math.max(0, Number(sess.totalSeats || 0)), 0) || DEFAULT_SLOT_CAPACITY;
                      const open = daySessions.reduce((sum, sess) => sum + Math.max(0, Number(sess.openSeats || 0)), 0);
                      return `${open} of ${total} slots available`;
                    }
                    const openDefault = Math.max(0, DEFAULT_SLOT_CAPACITY - activeAppointments.length);
                    return `${openDefault} of ${DEFAULT_SLOT_CAPACITY} slots available`;
                  })()}
                </span>
              </div>
              {daySessions.length === 0 && slots.length === 0 && !hasScheduleRules && (
                <div className="p-3.5 rounded-2xl border bg-emerald-50 border-emerald-600 text-emerald-950 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-black">Standard OPD Queue Session</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      {Math.max(0, DEFAULT_SLOT_CAPACITY - activeAppointments.length)} of {DEFAULT_SLOT_CAPACITY} default seats open
                    </p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-700 text-white">
                    Selected
                  </span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {daySessions.map((sess, idx) => {
                  const active = selectedSession?.id === sess.id;
                  return (
                    <button
                      key={sess.id || idx}
                      type="button"
                      onClick={() => {
                        setSelectedSession(sess);
                        const picked =
                          slots.find(
                            (s) =>
                              isSlotBookable(s, selectedDate) &&
                              Number(s.startMinute) >= Number(sess.startMinute) &&
                              Number(s.startMinute) < Number(sess.endMinute)
                          ) || null;
                        setSelectedSlot(picked);
                      }}
                      className={`p-3.5 rounded-2xl border text-left transition-all flex items-center justify-between ${
                        active
                          ? "bg-emerald-50 border-emerald-600 ring-1 ring-emerald-600 text-emerald-950"
                          : "bg-white border-slate-200 text-slate-700 hover:border-emerald-300"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-black flex flex-wrap items-center gap-1.5">
                          <span>Slot {idx + 1}: {sess.label}</span>
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-mono text-[10px] font-extrabold">
                            {sess.feePaise != null ? `₹${Math.round(Number(sess.feePaise) / 100)}` : (selectedChamber?.fee || '₹500')}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {sess.totalSeats > 0
                            ? `${sess.openSeats} of ${sess.totalSeats} seats open`
                            : 'Live Serial Token Queue'}
                        </p>
                      </div>
                      {active && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-700 text-white">
                          Selected
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {(() => {
                const sessionSlots = selectedSession
                  ? slots.filter(
                      (sl) =>
                        Number(sl.startMinute) >= Number(selectedSession.startMinute) &&
                        Number(sl.startMinute) < Number(selectedSession.endMinute)
                    )
                  : slots;
                if (sessionSlots.length <= 1) return null;
                const fmt12 = (min) => {
                  const h = Math.floor(min / 60);
                  const m = min % 60;
                  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
                };
                return (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                      Available Time Windows
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {sessionSlots.map((sl) => {
                        const open = isSlotBookable(sl, selectedDate);
                        const active = selectedSlot?.id === sl.id;
                        const rem = getRemainingSeats(sl);
                        const lbl = `${sl.startTimeFormatted || fmt12(sl.startMinute)} - ${sl.endTimeFormatted || fmt12(sl.endMinute)}`;
                        return (
                          <button
                            key={sl.id}
                            type="button"
                            disabled={!open}
                            onClick={() => setSelectedSlot(sl)}
                            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                              active
                                ? 'bg-emerald-700 text-white border-emerald-700'
                                : open
                                ? 'bg-surface-warm text-forest-900 border-brandBorder-subtle hover:border-emerald-500'
                                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                            }`}
                          >
                            {lbl} ({open ? `${rem} left` : 'Full'}){sl.consultationFeePaise != null ? ` • ₹${Math.round(Number(sl.consultationFeePaise) / 100)}` : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          <div className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-subtle space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading font-extrabold text-base text-forest-800 flex items-center gap-2">
                <Ticket className="w-4 h-4 text-forest-600" />
                <span>3. Live Serial Queue</span>
              </h2>
              {loadingSlots ? (
                <div className="flex items-center gap-1.5 text-xs text-forest-600 font-bold">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Syncing queue...</span>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  <Radio className="w-3 h-3 animate-pulse" />
                  Live Auto-Sync
                </span>
              )}
            </div>

            {loadingSlots ? (
              <div className="h-24 rounded-2xl bg-forest-50/70 animate-pulse border border-forest-100" />
            ) : !liveQueue && daySessions.length === 0 && slots.length === 0 && hasScheduleRules ? (
              <div className="p-6 rounded-2xl bg-surface-warm border border-brandBorder-subtle text-center space-y-2">
                <Ticket className="w-8 h-8 text-forest-400 mx-auto" />
                <p className="text-xs font-heading font-bold text-forest-800">
                  No consultation queue scheduled for this date
                </p>
                <p className="text-[11px] text-brandText-secondary max-w-xs mx-auto">
                  Please pick another available date from the calendar above.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {!selectedSlot && slots.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                    {liveQueue?.status === 'CLOSED'
                      ? 'Live queue is closed for this date. Pick another date above to book.'
                      : 'All assigned slots are full or ended for this date. Pick another date above to book.'}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3.5 rounded-2xl bg-forest-700 text-white text-center shadow-xs">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-200 block">
                      {selectedSlot ? 'Your Serial' : 'Next Token'}
                    </span>
                    <span className="text-2xl font-heading font-black mt-0.5 block">
                      #{nextSerialNumber}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-forest-50 border border-forest-200 text-center">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-forest-600 block">
                      Now Serving
                    </span>
                    <span className="text-2xl font-heading font-black text-forest-900 mt-0.5 block">
                      {currentServingToken ? `#${currentServingToken}` : '—'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-surface-warm border border-brandBorder-subtle text-center">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-brandText-secondary block">
                      In Queue
                    </span>
                    <span className="text-2xl font-heading font-black text-forest-800 mt-0.5 flex items-center justify-center gap-1">
                      <Users className="w-4 h-4 text-forest-600" />
                      {waitingCount}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-surface-warm border border-brandBorder-subtle space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-forest-800">
                    <span>Live Token Queue ({activeAppointments.length} active)</span>
                    <span className="text-[10px] font-semibold text-brandText-secondary uppercase">
                      {liveQueue?.status || 'OPEN'}
                    </span>
                  </div>
                  {!user ? (
                    <p className="text-[11px] text-brandText-secondary">
                      Sign in to view active serial tokens and book your live queue token.
                    </p>
                  ) : activeAppointments.length === 0 ? (
                    <p className="text-[11px] text-brandText-secondary">
                      No tokens issued yet for {selectedDate} — book now to receive Token #1.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activeAppointments.map((entry) => {
                        const st = String(entry.status || 'BOOKED').toUpperCase();
                        const badgeCls =
                          st === 'IN_CONSULTATION'
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : st === 'CHECKED_IN'
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            : st === 'COMPLETED'
                            ? 'bg-slate-100 text-slate-500 border-slate-200 line-through'
                            : 'bg-white text-forest-900 border-forest-200';
                        const label =
                          st === 'IN_CONSULTATION'
                            ? 'Serving'
                            : st === 'CHECKED_IN'
                            ? 'Checked In'
                            : st === 'COMPLETED'
                            ? 'Done'
                            : 'Waiting';
                        return (
                          <span
                            key={entry.id || entry.tokenNumber}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${badgeCls}`}
                          >
                            <span>#{entry.tokenNumber}</span>
                            <span className="opacity-80 font-semibold">• {label}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-brandText-secondary bg-forest-50/60 border border-forest-100 rounded-xl px-3.5 py-2.5">
                  Serial tokens are assigned in order (<strong>#1, #2, #3...</strong>). If anyone ahead cancels, your serial number automatically moves up in real time with a live notification.
                </p>
              </div>
            )}
          </div>

          {/* 4. Patient Details Form */}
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
                Reason / Symptoms for Consultation *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Fever & cough for 3 days, regular checkup"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-brandBorder-subtle bg-surface-warm text-xs text-brandText-main focus:outline-none focus:border-forest-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-forest-800 uppercase tracking-wider mb-1.5">
                Additional Notes (Optional)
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

        {/* Right Column - 5 cols */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
          <div className="bg-surface-pure rounded-3xl p-6 border border-brandBorder-subtle shadow-card space-y-5">
            <h3 className="font-heading font-extrabold text-base text-forest-800 pb-3 border-b border-brandBorder-light">
              Booking Summary
            </h3>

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
                  <Ticket className="w-3.5 h-3.5 text-forest-600" />
                  <span>Next Serial Token:</span>
                </span>
                <span className="font-heading font-black text-emerald-700">
                  #{nextSerialNumber} (Live Queue)
                </span>
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-brandBorder-light">
                <span className="text-brandText-secondary font-medium">Consultation Fee:</span>
                <span className="font-heading font-black text-forest-800 text-base">
                  {resolvedConsultationFee}
                </span>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-surface-warm border border-brandBorder-subtle flex items-start gap-2.5 text-[11px] text-brandText-secondary">
              <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
              <span>
                <strong>Zero Advance Payment:</strong> Pay consultation fee at clinic counter. Real-time serial token issued instantly.
              </span>
            </div>

            <Button
              variant="primary"
              size="lg"
              isLoading={submitting}
              disabled={
                submitting ||
                !selectedChamber ||
                !selectedDate ||
                (slots.length > 0 ? !selectedSlot : !canBookOpenFallback) ||
                Boolean(
                  selectedChamber?.isUnavailable ||
                  selectedChamber?.dutyStatus === 'OFFLINE' ||
                  (!(doctor?.chambers?.length > 0) && (doctor?.isUnavailable || doctor?.dutyStatus === 'OFFLINE'))
                )
              }
              onClick={handleSubmitBooking}
              className="w-full font-bold shadow-card"
            >
              {selectedChamber?.isUnavailable || selectedChamber?.dutyStatus === 'OFFLINE'
                ? 'Unavailable at this Clinic'
                : (!(doctor?.chambers?.length > 0) && (doctor?.isUnavailable || doctor?.dutyStatus === 'OFFLINE'))
                ? 'Doctor Currently Unavailable'
                : slots.length > 0 && !selectedSlot
                ? 'No Open Slots — Pick Another Date'
                : slots.length === 0 && !canBookOpenFallback
                ? 'No Schedule on Selected Date'
                : `Confirm & Get Token #${nextSerialNumber}`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookAppointmentPage;
