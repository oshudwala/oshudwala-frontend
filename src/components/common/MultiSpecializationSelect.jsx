import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Check, ChevronDown, Plus, X, Search } from 'lucide-react';

export const DEFAULT_DOCTOR_SPECIALIZATIONS = [
  'General Physician',
  'Cardiology',
  'Dermatology',
  'Pediatrics',
  'Gynecology & Obstetrics',
  'Orthopedics',
  'ENT (Ear, Nose & Throat)',
  'Neurology',
  'Psychiatry',
  'Gastroenterology',
  'Diabetology & Endocrinology',
  'Pulmonology',
  'Ophthalmology',
  'Dental Care',
  'Ayurveda & Homeopathy',
];

/**
 * Normalize specializations from various doctor shapes (array of relations, array of strings, or comma-separated string)
 */
export const extractSpecializationNames = (doctor) => {
  if (!doctor) return ['General Physician'];
  if (Array.isArray(doctor.specializations) && doctor.specializations.length > 0) {
    const names = doctor.specializations
      .map((s) => (typeof s === 'string' ? s : s?.specialization?.name || s?.name))
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter(Boolean);
    if (names.length > 0) return Array.from(new Set(names));
  }
  const raw = doctor.specialization || doctor.specialty;
  if (typeof raw === 'string' && raw.trim()) {
    const split = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (split.length > 0) return Array.from(new Set(split));
  }
  return ['General Physician'];
};

/**
 * Multi-select specialization picker with searchable checklist and inline custom add.
 */
export const MultiSpecializationSelect = ({
  selectedNames = [],
  availableSpecializations = [],
  onChange,
  onCreateSpecialization,
  disabled = false,
  label = 'Specializations *',
  placeholder = 'Search or select specializations...',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [customInput, setCustomInput] = useState('');
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const containerRef = useRef(null);

  const normalizedSelected = useMemo(() => {
    const list = Array.isArray(selectedNames)
      ? selectedNames
      : String(selectedNames || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
    return Array.from(new Set(list));
  }, [selectedNames]);

  const allOptions = useMemo(() => {
    const map = new Map();
    (availableSpecializations || []).forEach((item) => {
      const name = typeof item === 'string' ? item.trim() : String(item?.name || '').trim();
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), { id: item?.id || null, name });
      }
    });
    DEFAULT_DOCTOR_SPECIALIZATIONS.forEach((name) => {
      if (!map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), { id: null, name });
      }
    });
    normalizedSelected.forEach((name) => {
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), { id: null, name });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [availableSpecializations, normalizedSelected]);

  const filteredOptions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return allOptions;
    return allOptions.filter((opt) => opt.name.toLowerCase().includes(q));
  }, [allOptions, searchTerm]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isSelected = (name) =>
    normalizedSelected.some((s) => s.toLowerCase() === name.toLowerCase());

  const handleToggle = (name) => {
    if (disabled) return;
    if (isSelected(name)) {
      onChange(normalizedSelected.filter((s) => s.toLowerCase() !== name.toLowerCase()));
    } else {
      onChange([...normalizedSelected, name]);
    }
  };

  const handleAddCustom = async () => {
    const trimmed = customInput.trim();
    if (!trimmed || disabled || isAddingCustom) return;

    const existing = allOptions.find((o) => o.name.toLowerCase() === trimmed.toLowerCase());
    const finalName = existing ? existing.name : trimmed;

    if (!existing && typeof onCreateSpecialization === 'function') {
      setIsAddingCustom(true);
      try {
        const created = await onCreateSpecialization(trimmed);
        const createdName = created?.name || trimmed;
        if (!isSelected(createdName)) {
          onChange([...normalizedSelected, createdName]);
        }
      } catch {
        if (!isSelected(trimmed)) {
          onChange([...normalizedSelected, trimmed]);
        }
      } finally {
        setIsAddingCustom(false);
      }
    } else if (!isSelected(finalName)) {
      onChange([...normalizedSelected, finalName]);
    }

    setCustomInput('');
  };

  return (
    <div ref={containerRef} className="relative">
      {label && (
        <div className="flex items-center justify-between mb-1">
          <label className="block text-xs font-semibold text-brandText-main">
            {label}
          </label>
          <span className="text-[10px] font-medium text-brandText-muted">
            {normalizedSelected.length} selected
          </span>
        </div>
      )}

      {/* Selected chips + toggle button */}
      <div
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`min-h-[38px] w-full px-2.5 py-1.5 bg-surface-warm border rounded-xl transition-colors flex items-center justify-between gap-2 ${
          disabled
            ? 'opacity-60 cursor-not-allowed border-brandBorder-subtle'
            : isOpen
            ? 'border-forest-500 ring-1 ring-forest-500/20 cursor-pointer'
            : 'border-brandBorder-subtle hover:border-forest-400 cursor-pointer'
        }`}
      >
        <div className="flex flex-wrap gap-1.5 flex-1 min-w-0">
          {normalizedSelected.length > 0 ? (
            normalizedSelected.map((spec) => (
              <span
                key={spec}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-forest-100 text-forest-900 border border-forest-200 text-[11px] font-semibold"
              >
                <span className="truncate max-w-[160px]">{spec}</span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggle(spec);
                    }}
                    className="text-forest-700 hover:text-red-600 focus:outline-none"
                    aria-label={`Remove ${spec}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))
          ) : (
            <span className="text-xs text-brandText-muted px-1">{placeholder}</span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-brandText-muted flex-shrink-0 transition-transform ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </div>

      {/* Dropdown menu */}
      {isOpen && !disabled && (
        <div className="mt-1.5 w-full bg-white border border-brandBorder-subtle rounded-xl shadow-lg p-2.5 space-y-2 z-30">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-brandText-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter specializations..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-surface-warm border border-brandBorder-subtle rounded-lg focus:outline-none focus:border-forest-500"
            />
          </div>

          <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt) => {
                const checked = isSelected(opt.name);
                return (
                  <button
                    key={opt.name}
                    type="button"
                    onClick={() => handleToggle(opt.name)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium text-left transition-colors ${
                      checked
                        ? 'bg-forest-50 text-forest-900 font-semibold'
                        : 'hover:bg-surface-warm text-brandText-main'
                    }`}
                  >
                    <span className="truncate">{opt.name}</span>
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border flex-shrink-0 ${
                        checked
                          ? 'bg-forest-700 border-forest-700 text-white'
                          : 'border-brandBorder-subtle bg-white'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="text-[11px] text-brandText-muted text-center py-2">
                No matching specialization
              </p>
            )}
          </div>

          {/* Inline custom specialization add */}
          <div className="pt-2 border-t border-brandBorder-light flex items-center gap-1.5">
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustom();
                }
              }}
              placeholder="+ Add new specialization..."
              className="flex-1 px-2.5 py-1.5 text-xs bg-surface-warm border border-brandBorder-subtle rounded-lg focus:outline-none focus:border-forest-500"
            />
            <button
              type="button"
              onClick={handleAddCustom}
              disabled={!customInput.trim() || isAddingCustom}
              className="px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-forest-700 text-white hover:bg-forest-800 disabled:opacity-50 inline-flex items-center gap-1 flex-shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              {isAddingCustom ? 'Adding...' : 'Add'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MultiSpecializationSelect;
