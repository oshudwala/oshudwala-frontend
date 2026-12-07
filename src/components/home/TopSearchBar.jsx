import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Mic,
  X,
  Stethoscope,
  Building2,
  Store,
  ArrowRight,
  ShoppingBag,
  FileText,
  PhoneCall,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useCart } from '../../context/CartContext';
import { doctorsData } from '../../data/doctorsData';
import { clinicsData } from '../../data/clinicsData';
import { pharmacyService } from '../../services/pharmacyService';
import { doctorService } from '../../services/doctorService';
import VoiceSearchOverlay from '../common/VoiceSearchOverlay';

export const TopSearchBar = ({ onOpenPrescription, showMobileQuickActions = false }) => {
  const navigate = useNavigate();
  const { t, language, isBengali } = useLanguage();
  const { itemCount, setIsCartDrawerOpen } = useCart();

  const [query, setQuery] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const searchContainerRef = useRef(null);

  const whatsappNumber = import.meta.env.VITE_WHATSAPP_NUMBER || '+919800000000';
  const cleanWhatsappNumber = whatsappNumber.replace(/[^0-9]/g, '');
  const helplineNumber = import.meta.env.VITE_HELPLINE_NUMBER || '+91 98000 00000';
  const cleanHelplineNumber = helplineNumber.replace(/[^0-9+]/g, '');
  const whatsappUrl = `https://wa.me/${cleanWhatsappNumber}?text=${encodeURIComponent(
    'Hello Oshud Wala! I would like to order medicines.'
  )}`;

  // Dynamic entities from backend (Doctors, Clinics, Pharmacies only)
  const [liveDoctors, setLiveDoctors] = useState([]);
  const [liveClinics, setLiveClinics] = useState([]);
  const [livePharmacies, setLivePharmacies] = useState([]);

  useEffect(() => {
    pharmacyService
      .getPharmacies()
      .then((res) => {
        const list = res?.pharmacies || [];
        if (list.length > 0) {
          setLiveClinics(list.filter((p) => p.hasClinicService || (p.doctorsCount && p.doctorsCount > 0)));
          setLivePharmacies(list.filter((p) => p.hasMedicineService !== false));
        }
      })
      .catch(() => {});

    doctorService
      .getDoctors()
      .then((res) => {
        if (res?.doctors?.length > 0) {
          setLiveDoctors(res.doctors);
        }
      })
      .catch(() => {});
  }, []);

  // Live matching results (Doctors, Clinics, Pharmacies ONLY — no medicines)
  const [matchingDoctors, setMatchingDoctors] = useState([]);
  const [matchingClinics, setMatchingClinics] = useState([]);
  const [matchingPharmacies, setMatchingPharmacies] = useState([]);

  useEffect(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) {
      setMatchingDoctors([]);
      setMatchingClinics([]);
      setMatchingPharmacies([]);
      return;
    }

    // 1. Match Doctors
    const sourceDocs = liveDoctors.length > 0 ? liveDoctors : doctorsData;
    const docs = (sourceDocs || [])
      .filter(
        (d) =>
          d.name?.toLowerCase().includes(clean) ||
          d.fullName?.toLowerCase().includes(clean) ||
          d.specialization?.toLowerCase().includes(clean) ||
          d.clinicName?.toLowerCase().includes(clean)
      )
      .slice(0, 4);

    // 2. Match Clinics
    const sourceClins = liveClinics.length > 0 ? liveClinics : clinicsData;
    const clins = (sourceClins || [])
      .filter(
        (c) =>
          c.name?.toLowerCase().includes(clean) ||
          c.area?.toLowerCase().includes(clean) ||
          c.address?.toLowerCase().includes(clean) ||
          c.city?.toLowerCase().includes(clean) ||
          c.pincode?.toLowerCase().includes(clean)
      )
      .slice(0, 3);

    // 3. Match Pharmacies
    const pharms = (livePharmacies || [])
      .filter(
        (p) =>
          p.name?.toLowerCase().includes(clean) ||
          p.area?.toLowerCase().includes(clean) ||
          p.address?.toLowerCase().includes(clean) ||
          p.city?.toLowerCase().includes(clean) ||
          p.pincode?.toLowerCase().includes(clean)
      )
      .slice(0, 3);

    setMatchingDoctors(docs);
    setMatchingClinics(clins);
    setMatchingPharmacies(pharms);
  }, [query, liveDoctors, liveClinics, livePharmacies]);

  // Click outside listener for suggestions
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setIsFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e?.preventDefault();
    const clean = query.trim();
    if (!clean) return;

    setIsFocused(false);
    navigate(`/appointments?search=${encodeURIComponent(clean)}`);
  };

  const handleVoiceResult = (spokenText) => {
    setIsVoiceOpen(false);
    if (!spokenText) return;
    const cleaned = String(spokenText).trim().replace(/[.,!?।]+$/g, '');
    if (!cleaned) return;
    setQuery(cleaned);
    setIsFocused(true);
  };

  const hasSuggestions =
    isFocused &&
    query.trim().length > 0 &&
    (matchingDoctors.length > 0 || matchingClinics.length > 0 || matchingPharmacies.length > 0);

  return (
    <div className="sticky lg:static top-[var(--header-height,68px)] lg:top-auto z-30 w-full bg-surface-pure/95 lg:bg-surface-canvas/90 backdrop-blur-md lg:backdrop-blur-none border-b border-brandBorder-subtle/70 lg:border-b-0 shadow-subtle lg:shadow-none py-2.5 sm:py-3 transition-all">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        {/* Row 1: Search Bar + Cart Button beside it (Mobile & Desktop) */}
        <div className="flex items-center gap-2 sm:gap-3.5">
          {/* Main Sleek Search Bar */}
          <div ref={searchContainerRef} className="relative flex-1">
            <form
              onSubmit={handleSearchSubmit}
              className={`relative flex items-center min-h-[52px] bg-surface-pure rounded-2xl lg:rounded-full border transition-all duration-200 shadow-xs ${
                isFocused
                  ? 'border-forest-600 ring-2 ring-forest-400/20 shadow-md'
                  : 'border-brandBorder-subtle hover:border-forest-300'
              }`}
            >
              {/* Search Icon */}
              <div className="pl-3.5 sm:pl-4 text-forest-700 flex-shrink-0">
                <Search className="w-4 h-4 sm:w-5 sm:h-5 text-forest-700" />
              </div>

              {/* Text Input */}
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setIsFocused(true)}
                placeholder={
                  isBengali
                    ? 'ডাক্তার, ক্লিনিক বা ফার্মেসি খুঁজুন...'
                    : 'Search doctors, clinics, pharmacies...'
                }
                className="w-full py-3.5 pl-2.5 pr-20 text-xs sm:text-sm font-medium text-forest-950 bg-transparent placeholder:text-brandText-muted focus:outline-none"
              />

              {/* Actions inside input: Clear (X) + Voice Mic Button */}
              <div className="absolute right-2 sm:right-2.5 flex items-center gap-1">
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setIsFocused(false);
                    }}
                    className="p-1 rounded-full text-gray-400 hover:text-forest-700 hover:bg-forest-50 transition-colors"
                    title="Clear"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {/* Voice Search Button */}
                <button
                  type="button"
                  onClick={() => setIsVoiceOpen(true)}
                  className="p-2 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-800 transition-all border border-emerald-200/80 shadow-2xs hover:scale-105 active:scale-95 group"
                  title={t('search_voice_tooltip')}
                >
                  <Mic className="w-4 h-4 text-emerald-700 group-hover:text-emerald-800" />
                </button>
              </div>
            </form>

            {/* Live Autocomplete Dropdown — Doctors, Clinics, Pharmacies ONLY */}
            {hasSuggestions && (
              <div className="absolute left-0 right-0 top-full mt-2 bg-surface-pure rounded-2xl border border-brandBorder-subtle shadow-floating overflow-hidden z-50 divide-y divide-brandBorder-light/60 animate-fade-in max-h-[75vh] overflow-y-auto">
                {/* 1. Doctors matches */}
                {matchingDoctors.length > 0 && (
                  <div className="p-2 sm:p-3">
                    <p className="px-2 pb-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-brandText-muted flex items-center gap-1.5">
                      <Stethoscope className="w-3.5 h-3.5 text-blue-600" />
                      <span>{t('search_doctors', 'Doctors')}</span>
                    </p>
                    <div className="space-y-1">
                      {matchingDoctors.map((d) => (
                        <div
                          key={d.id}
                          onClick={() => {
                            navigate(`/doctors/${d.id}`);
                            setIsFocused(false);
                          }}
                          className="flex items-center justify-between p-2 rounded-xl hover:bg-blue-50/50 transition-colors cursor-pointer group"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {d.image ? (
                              <img
                                src={d.image}
                                alt={d.name}
                                className="w-8 h-8 rounded-full object-cover border border-brandBorder-subtle flex-shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-forest-100 border border-brandBorder-subtle flex items-center justify-center text-forest-700 font-bold text-[10px] flex-shrink-0">
                                {d.name
                                  ?.replace(/^Dr\.\s*/i, '')
                                  .split(' ')
                                  .map((n) => n[0])
                                  .slice(0, 2)
                                  .join('') || <Stethoscope className="w-4 h-4" />}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-forest-900 group-hover:text-blue-700 truncate">
                                {d.name || d.fullName}
                              </p>
                              <p className="text-[10px] text-brandText-secondary truncate">
                                {[d.specialization, d.clinicName].filter(Boolean).join(' • ')}
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full flex-shrink-0">
                            Book Slot
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2. Clinics matches */}
                {matchingClinics.length > 0 && (
                  <div className="p-2 sm:p-3">
                    <p className="px-2 pb-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-brandText-muted flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-purple-600" />
                      <span>{t('search_clinics', 'Clinics')}</span>
                    </p>
                    <div className="space-y-1">
                      {matchingClinics.map((c) => (
                        <div
                          key={c.id}
                          onClick={() => {
                            navigate(`/appointments?clinic=${c.id}`);
                            setIsFocused(false);
                          }}
                          className="flex items-center justify-between p-2 rounded-xl hover:bg-purple-50/50 transition-colors cursor-pointer group"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {c.image ? (
                              <img
                                src={c.image}
                                alt={c.name}
                                className="w-8 h-8 rounded-lg object-cover border border-brandBorder-subtle flex-shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-purple-50 border border-brandBorder-subtle flex items-center justify-center text-purple-700 flex-shrink-0">
                                <Building2 className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-forest-900 group-hover:text-purple-700 truncate">
                                {c.name}
                              </p>
                              <p className="text-[10px] text-brandText-secondary truncate">
                                {[c.area || c.city || c.address, c.chamberCount].filter(Boolean).join(' • ')}
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full flex-shrink-0">
                            Clinic
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. Pharmacies matches */}
                {matchingPharmacies.length > 0 && (
                  <div className="p-2 sm:p-3">
                    <p className="px-2 pb-1.5 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-brandText-muted flex items-center gap-1.5">
                      <Store className="w-3.5 h-3.5 text-forest-600" />
                      <span>{isBengali ? 'ফার্মেসি' : 'Pharmacies'}</span>
                    </p>
                    <div className="space-y-1">
                      {matchingPharmacies.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => {
                            navigate(`/appointments?clinic=${p.id}`);
                            setIsFocused(false);
                          }}
                          className="flex items-center justify-between p-2 rounded-xl hover:bg-forest-50/70 transition-colors cursor-pointer group"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {p.image ? (
                              <img
                                src={p.image}
                                alt={p.name}
                                className="w-8 h-8 rounded-lg object-cover border border-brandBorder-subtle flex-shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-lg bg-forest-50 border border-brandBorder-subtle flex items-center justify-center text-forest-700 flex-shrink-0">
                                <Store className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-forest-900 group-hover:text-forest-700 truncate">
                                {p.name}
                              </p>
                              <p className="text-[10px] text-brandText-secondary truncate">
                                {[p.area || p.city, p.address].filter(Boolean).join(' • ')}
                              </p>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-forest-700 bg-forest-50 px-2 py-0.5 rounded-full flex-shrink-0">
                            Pharmacy
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* View All search button */}
                <div className="p-2 bg-surface-warm/50 text-center">
                  <button
                    type="button"
                    onClick={handleSearchSubmit}
                    className="w-full py-1.5 text-xs font-bold text-forest-800 hover:text-forest-900 flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>{t('search_view_all', 'View all results')} for &ldquo;{query}&rdquo;</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Cart Button beside Search Bar (Mobile & Desktop) */}
          <button
            type="button"
            onClick={() => setIsCartDrawerOpen(true)}
            className="flex items-center justify-center gap-1.5 sm:gap-2 h-[52px] px-3.5 sm:px-5 rounded-2xl lg:rounded-full bg-forest-800 hover:bg-forest-900 text-white text-xs sm:text-sm font-bold transition-all shadow-sm hover:scale-[1.02] active:scale-95 group border border-forest-700 flex-shrink-0"
            aria-label="Open Cart"
            title="View your medicine cart"
          >
            <div className="relative">
              <ShoppingBag className="w-5 h-5 text-emerald-300 group-hover:rotate-6 transition-transform" />
              {itemCount > 0 && (
                <span className="absolute -top-2 -right-2.5 bg-rose-500 text-white text-[10px] font-extrabold min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center ring-1.5 ring-white">
                  {itemCount}
                </span>
              )}
            </div>
            <span className="font-heading font-extrabold tracking-tight">
              {t('cart', 'Cart')}
            </span>
          </button>
        </div>

        {/* Row 2 (Mobile View Only): Upload Rx, Call & WhatsApp */}
        {showMobileQuickActions && (
          <div className="lg:hidden absolute left-0 right-0 top-full bg-surface-pure/95 backdrop-blur-md border-b border-brandBorder-subtle/80 shadow-subtle px-3 pb-2.5 pt-1 animate-fade-in">
            <div className="max-w-7xl mx-auto grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (typeof onOpenPrescription === 'function') {
                    onOpenPrescription();
                  } else {
                    navigate('/?uploadPrescription=1');
                  }
                }}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-forest-700 hover:bg-forest-800 text-white font-bold text-[11px] shadow-xs active:scale-95 transition-all"
                title="Upload doctor's prescription"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-300 flex-shrink-0" />
                <span className="whitespace-nowrap truncate">
                  {isBengali ? 'প্রেসক্রিপশন দিন' : 'Upload Rx'}
                </span>
              </button>

              <a
                href={`tel:${cleanHelplineNumber}`}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-forest-50 hover:bg-forest-100 text-forest-800 font-bold text-[11px] border border-forest-200/80 active:scale-95 transition-all"
                title="Call 24/7 Helpline"
              >
                <PhoneCall className="w-3.5 h-3.5 text-forest-700 flex-shrink-0" />
                <span className="whitespace-nowrap truncate">
                  {isBengali ? 'কল করুন' : 'Call'}
                </span>
              </a>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-[#25D366] hover:bg-[#20ba59] text-white font-bold text-[11px] shadow-xs active:scale-95 transition-all"
                title="Order via WhatsApp"
              >
                <svg className="w-3.5 h-3.5 fill-current flex-shrink-0" viewBox="0 0 24 24">
                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
                </svg>
                <span className="whitespace-nowrap truncate">
                  {isBengali ? 'হোয়াটসঅ্যাপ' : 'WhatsApp'}
                </span>
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Voice Search Overlay Modal */}
      <VoiceSearchOverlay
        open={isVoiceOpen}
        onClose={() => setIsVoiceOpen(false)}
        onResult={handleVoiceResult}
        locale={language}
      />
    </div>
  );
};

export default TopSearchBar;
