import React, { useState, useRef, useEffect } from 'react';
import { Clock, Check, X, Minus, Plus } from 'lucide-react';

const parseTime12 = (val) => {
  const m = String(val || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return { hour: 10, minute: 0, period: 'AM' };
  let h = Number(m[1]);
  if (h < 1 || h > 12) h = 12;
  const min = Math.max(0, Math.min(59, Number(m[2]) || 0));
  const period = /pm/i.test(m[3]) ? 'PM' : 'AM';
  return { hour: h, minute: min, period };
};

const formatTime12 = (hour, minute, period) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;

const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

export const ClockTimePicker = ({
  value = '10:00 AM',
  onChange,
  label = 'Select Time',
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('hour'); // 'hour' | 'minute'
  const [hour, setHour] = useState(10);
  const [minute, setMinute] = useState(0);
  const [period, setPeriod] = useState('AM');
  const dialRef = useRef(null);
  const draggingRef = useRef(false);

  const openPicker = () => {
    const parsed = parseTime12(value);
    setHour(parsed.hour);
    setMinute(parsed.minute);
    setPeriod(parsed.period);
    setMode('hour');
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const updateFromPointer = (clientX, clientY, currentMode) => {
    const el = dialRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;

    // Angle in degrees where 12 o'clock = 0, clockwise 0..360
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;

    if (currentMode === 'hour') {
      const idx = Math.round(deg / 30) % 12;
      setHour(idx === 0 ? 12 : idx);
    } else {
      const snapped5 = (Math.round(deg / 30) * 5) % 60;
      setMinute(snapped5);
    }
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateFromPointer(e.clientX, e.clientY, mode);
  };

  const handlePointerMove = (e) => {
    if (!draggingRef.current) return;
    updateFromPointer(e.clientX, e.clientY, mode);
  };

  const handlePointerUp = (e) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    updateFromPointer(e.clientX, e.clientY, mode);
    if (mode === 'hour') {
      setTimeout(() => setMode('minute'), 120);
    }
  };

  const adjustMinute = (delta) => {
    setMinute((prev) => (prev + delta + 60) % 60);
  };

  const handleConfirm = () => {
    onChange?.(formatTime12(hour, minute, period));
    setOpen(false);
  };

  const dialSize = 224;
  const center = dialSize / 2;
  const radius = 84;

  const activeAngleDeg =
    mode === 'hour' ? (hour % 12) * 30 : (minute / 60) * 360;
  const handRad = ((activeAngleDeg - 90) * Math.PI) / 180;
  const handX = center + radius * Math.cos(handRad);
  const handY = center + radius * Math.sin(handRad);

  const dialNumbers = mode === 'hour' ? HOURS : MINUTES;

  return (
    <>
      <button
        type="button"
        onClick={openPicker}
        className={`w-full ${
          compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
        } text-xs font-bold text-forest-900 bg-surface-warm/50 hover:bg-forest-50/60 border border-brandBorder-subtle hover:border-forest-500 rounded-xl flex items-center justify-between gap-2 transition-all focus:outline-none focus:border-forest-600`}
      >
        <span className="font-mono tracking-tight">{value || '10:00 AM'}</span>
        <Clock className="w-3.5 h-3.5 text-forest-700 flex-shrink-0" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div className="fixed inset-0 bg-forest-900/55 backdrop-blur-[2px]" />

          <div
            className="relative z-10 w-full max-w-[310px] bg-surface-pure rounded-3xl shadow-floating border border-brandBorder-subtle overflow-hidden animate-scale-up"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Digital Clock Display Header */}
            <div className="bg-forest-800 text-white px-5 py-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-200 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1 rounded-lg text-emerald-100 hover:bg-white/15 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 font-mono">
                  <button
                    type="button"
                    onClick={() => setMode('hour')}
                    className={`px-2.5 py-1.5 rounded-xl text-3xl font-extrabold leading-none transition-colors ${
                      mode === 'hour'
                        ? 'bg-white text-forest-900 shadow-sm'
                        : 'bg-white/10 text-emerald-100 hover:bg-white/20'
                    }`}
                  >
                    {String(hour).padStart(2, '0')}
                  </button>
                  <span className="text-2xl font-extrabold text-emerald-200 pb-0.5">:</span>
                  <button
                    type="button"
                    onClick={() => setMode('minute')}
                    className={`px-2.5 py-1.5 rounded-xl text-3xl font-extrabold leading-none transition-colors ${
                      mode === 'minute'
                        ? 'bg-white text-forest-900 shadow-sm'
                        : 'bg-white/10 text-emerald-100 hover:bg-white/20'
                    }`}
                  >
                    {String(minute).padStart(2, '0')}
                  </button>
                </div>

                {/* AM / PM Switcher */}
                <div className="flex flex-col gap-1 bg-white/10 p-1 rounded-xl">
                  {['AM', 'PM'].map((ap) => (
                    <button
                      key={ap}
                      type="button"
                      onClick={() => setPeriod(ap)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold tracking-wide transition-all ${
                        period === ap
                          ? 'bg-emerald-400 text-forest-950 shadow-sm'
                          : 'text-emerald-100 hover:bg-white/10'
                      }`}
                    >
                      {ap}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Interactive Analog Clock Face */}
            <div className="p-5 flex flex-col items-center space-y-4">
              <div className="text-[11px] font-bold text-brandText-secondary">
                {mode === 'hour' ? 'Tap or drag to choose Hour' : 'Tap or drag to choose Minute'}
              </div>

              <div
                ref={dialRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                style={{ width: dialSize, height: dialSize }}
                className="relative rounded-full bg-surface-warm border border-forest-200 select-none touch-none cursor-pointer shadow-inner"
              >
                {/* Clock Hand SVG */}
                <svg
                  width={dialSize}
                  height={dialSize}
                  className="absolute inset-0 pointer-events-none"
                >
                  <line
                    x1={center}
                    y1={center}
                    x2={handX}
                    y2={handY}
                    stroke="#166534"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <circle cx={center} cy={center} r="4.5" fill="#166534" />
                  <circle cx={handX} cy={handY} r="16" fill="#166534" />
                </svg>

                {/* Dial Numbers */}
                {dialNumbers.map((num, idx) => {
                  const angleDeg = idx * 30;
                  const rad = ((angleDeg - 90) * Math.PI) / 180;
                  const x = center + radius * Math.cos(rad);
                  const y = center + radius * Math.sin(rad);
                  const isSelected =
                    mode === 'hour' ? hour === num : minute === num;
                  const display =
                    mode === 'hour' ? String(num) : String(num).padStart(2, '0');

                  return (
                    <div
                      key={num}
                      style={{
                        left: `${x}px`,
                        top: `${y}px`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`absolute w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold pointer-events-none transition-colors ${
                        isSelected ? 'text-white' : 'text-forest-900'
                      }`}
                    >
                      {display}
                    </div>
                  );
                })}
              </div>

              {/* Fine-tune exact minute controls */}
              <div className="w-full flex items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('minute');
                    adjustMinute(-1);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-warm hover:bg-forest-50 border border-brandBorder-subtle text-[11px] font-bold text-forest-800 transition-colors"
                >
                  <Minus className="w-3 h-3" />
                  <span>1 min</span>
                </button>
                <span className="text-xs font-mono font-extrabold text-forest-900">
                  {formatTime12(hour, minute, period)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMode('minute');
                    adjustMinute(1);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-surface-warm hover:bg-forest-50 border border-brandBorder-subtle text-[11px] font-bold text-forest-800 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>1 min</span>
                </button>
              </div>

              {/* Confirm / Cancel Footer */}
              <div className="w-full flex items-center justify-end gap-2 pt-2 border-t border-brandBorder-subtle">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-brandText-secondary hover:bg-surface-warm transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirm}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-forest-700 hover:bg-forest-800 text-white text-xs font-bold shadow-sm transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Set Time</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ClockTimePicker;
