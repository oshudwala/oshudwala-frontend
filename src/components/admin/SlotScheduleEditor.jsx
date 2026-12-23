import React from 'react';
import { Clock, Plus, Trash2, Copy, CalendarDays, Users, Coins } from 'lucide-react';
import ClockTimePicker from '../common/ClockTimePicker';

export const SLOT_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const SLOT_FULL_WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const SLOT_MONTH_WEEKS = ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Last Week'];

const DAY_INDEX_SUN0 = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const DAYS_SUN0 = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULL_SUN0 = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEK_LABELS = { 1: 'Week 1', 2: 'Week 2', 3: 'Week 3', 4: 'Week 4', 5: 'Last Week' };

export const parseSlotTimeToMinutes = (label) => {
  const m = String(label || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return -1;
  const h = (Number(m[1]) % 12) + (/pm/i.test(m[3]) ? 12 : 0);
  return h * 60 + Number(m[2]);
};

export const formatMinutesTo12h = (mins) => {
  const safe = Math.max(0, Math.min(1439, Number(mins) || 0));
  const h24 = Math.floor(safe / 60);
  const m = safe % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const ap = h24 >= 12 ? 'PM' : 'AM';
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
};

export const createDefaultSlotRule = (overrides = {}) => ({
  startTime: '10:00 AM',
  endTime: '01:00 PM',
  maxCapacity: '25',
  fee: '',
  scheduleType: 'WEEKLY_CUSTOM',
  weeklyCustomDays: ['Mon', 'Wed', 'Fri'],
  weeklySpecificDay: 'Wednesday',
  monthlyWeeks: ['Week 1', 'Week 3'],
  monthlyWeekday: 'Saturday',
  exceptionDate: '',
  ...overrides,
});

const dayIdx = (v) => DAY_INDEX_SUN0[String(v || '').slice(0, 3).toLowerCase()];
const weekNum = (v) => {
  const m = String(v || '').match(/\d/);
  if (m) return Number(m[0]);
  if (/last/i.test(String(v || ''))) return 5;
  return null;
};

export const expandSlotToRules = (slot) => {
  const type = slot.scheduleType || 'WEEKLY_CUSTOM';
  const start = parseSlotTimeToMinutes(slot.startTime);
  const end = parseSlotTimeToMinutes(slot.endTime);
  const rules = [];
  if (type === 'DAILY') {
    rules.push({ recurrenceType: 'DAILY', dayOfWeek: 0, start, end });
  } else if (type === 'WEEKLY_CUSTOM') {
    const uniqDays = [...new Set((slot.weeklyCustomDays || []).map(dayIdx).filter((n) => n !== undefined))];
    uniqDays.forEach((d) => rules.push({ recurrenceType: 'WEEKLY', dayOfWeek: d, start, end }));
  } else if (type === 'WEEKLY_SPECIFIC_DAY') {
    const d = dayIdx(slot.weeklySpecificDay);
    if (d !== undefined) rules.push({ recurrenceType: 'WEEKLY', dayOfWeek: d, start, end });
  } else if (type === 'MONTHLY_SPECIFIC_WEEKDAY') {
    const d = dayIdx(slot.monthlyWeekday);
    const uniqWeeks = [...new Set((slot.monthlyWeeks || []).map(weekNum).filter(Boolean))];
    if (d !== undefined) {
      uniqWeeks.forEach((w) => rules.push({ recurrenceType: 'MONTHLY_WEEK_DAY', dayOfWeek: d, weekOfMonth: w, start, end }));
    }
  } else if (type === 'SPECIFIC_DATE_EXCEPTION') {
    const ds = String(slot.exceptionDate || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(ds)) {
      const dt = new Date(`${ds}T00:00:00Z`);
      rules.push({
        recurrenceType: 'SPECIFIC_DATE',
        dayOfWeek: dt.getUTCDay(),
        weekOfMonth: Math.ceil(dt.getUTCDate() / 7),
        specificDate: ds,
        start,
        end,
      });
    }
  }
  return rules;
};

const doRulesDayClash = (a, b) => {
  if (a.recurrenceType === 'DAILY' || b.recurrenceType === 'DAILY') return true;
  if (a.recurrenceType === 'SPECIFIC_DATE' && b.recurrenceType === 'SPECIFIC_DATE') {
    return a.specificDate === b.specificDate;
  }
  if (a.recurrenceType === 'SPECIFIC_DATE' && b.recurrenceType === 'MONTHLY_WEEK_DAY') {
    return a.dayOfWeek === b.dayOfWeek && a.weekOfMonth === b.weekOfMonth;
  }
  if (a.recurrenceType === 'MONTHLY_WEEK_DAY' && b.recurrenceType === 'SPECIFIC_DATE') {
    return b.dayOfWeek === a.dayOfWeek && b.weekOfMonth === a.weekOfMonth;
  }
  if (a.recurrenceType === 'MONTHLY_WEEK_DAY' && b.recurrenceType === 'MONTHLY_WEEK_DAY') {
    return a.dayOfWeek === b.dayOfWeek && a.weekOfMonth === b.weekOfMonth;
  }
  return a.dayOfWeek === b.dayOfWeek;
};

export const validateIndependentSlots = (slots) => {
  if (!Array.isArray(slots) || slots.length === 0) {
    return 'Please add at least one consultation slot.';
  }

  const expandedBySlot = [];

  for (let i = 0; i < slots.length; i++) {
    const sl = slots[i];
    const num = i + 1;
    const s = parseSlotTimeToMinutes(sl.startTime);
    const e = parseSlotTimeToMinutes(sl.endTime);
    if (s < 0 || e < 0) return `Slot ${num} has an invalid start or end time.`;
    if (s >= e) return `Slot ${num}: End time must be after start time (${sl.startTime} – ${sl.endTime}).`;

    const cap = Number(sl.maxCapacity);
    if (!Number.isFinite(cap) || cap < 1 || cap > 200) {
      return `Slot ${num}: Capacity must be between 1 and 200 patients.`;
    }
    if (sl.fee !== '' && sl.fee != null && (!Number.isFinite(Number(sl.fee)) || Number(sl.fee) < 0)) {
      return `Slot ${num}: Please enter a valid fee (0 or higher).`;
    }

    const type = sl.scheduleType || 'WEEKLY_CUSTOM';
    if (type === 'WEEKLY_CUSTOM' && (!Array.isArray(sl.weeklyCustomDays) || sl.weeklyCustomDays.length === 0)) {
      return `Slot ${num}: Please select at least one weekday.`;
    }
    if (type === 'MONTHLY_SPECIFIC_WEEKDAY' && (!Array.isArray(sl.monthlyWeeks) || sl.monthlyWeeks.length === 0)) {
      return `Slot ${num}: Please select at least one week of the month.`;
    }
    if (type === 'SPECIFIC_DATE_EXCEPTION' && !/^\d{4}-\d{2}-\d{2}$/.test(String(sl.exceptionDate || ''))) {
      return `Slot ${num}: Please pick a valid specific date.`;
    }

    const rules = expandSlotToRules(sl);
    if (rules.length === 0) {
      return `Slot ${num}: Please complete the schedule days/date.`;
    }
    expandedBySlot.push({ num, rules });
  }

  // Recurrence-aware overlap check across slots (same time on different days/weeks/dates is ALLOWED)
  for (let i = 0; i < expandedBySlot.length; i++) {
    for (let j = i + 1; j < expandedBySlot.length; j++) {
      for (const rA of expandedBySlot[i].rules) {
        for (const rB of expandedBySlot[j].rules) {
          const timeOverlap = rA.start < rB.end && rB.start < rA.end;
          if (timeOverlap && doRulesDayClash(rA, rB)) {
            return `Slot ${expandedBySlot[i].num} and Slot ${expandedBySlot[j].num} overlap on the same day and time. Change either the days or timing.`;
          }
        }
      }
    }
  }

  return null;
};

export const summarizeSingleSlot = (slot, defaultFee = '500') => {
  const timeStr = `${slot.startTime} – ${slot.endTime}`;
  const feeVal = slot.fee !== '' && slot.fee != null ? slot.fee : defaultFee;
  const capVal = slot.maxCapacity || '25';
  let when = '';
  switch (slot.scheduleType) {
    case 'DAILY':
      when = 'Daily';
      break;
    case 'WEEKLY_SPECIFIC_DAY':
      when = `Every ${slot.weeklySpecificDay || 'Wednesday'}`;
      break;
    case 'MONTHLY_SPECIFIC_WEEKDAY':
      when = `Monthly (${(slot.monthlyWeeks || []).join(' & ') || 'Week'} ${slot.monthlyWeekday || 'Saturday'})`;
      break;
    case 'SPECIFIC_DATE_EXCEPTION':
      when = `Date: ${slot.exceptionDate || 'Pending'}`;
      break;
    case 'WEEKLY_CUSTOM':
    default:
      when = `Weekly (${(slot.weeklyCustomDays || []).join(', ') || 'No days'})`;
      break;
  }
  return `${when} • ${timeStr} • ${capVal} seats • ₹${feeVal || 0}`;
};

export const groupRawSchedulesToSlots = (rawSchedules = [], fallbackAsg = {}) => {
  const active = Array.isArray(rawSchedules) ? rawSchedules.filter((s) => s.isActive !== false) : [];
  const defaultCap = String(fallbackAsg.maxCapacity || active[0]?.slotCapacity || 25);

  if (active.length === 0) {
    return [
      createDefaultSlotRule({
        startTime: fallbackAsg.startTime || '10:00 AM',
        endTime: fallbackAsg.endTime || '01:00 PM',
        maxCapacity: defaultCap,
        weeklyCustomDays:
          Array.isArray(fallbackAsg.availableDays) && fallbackAsg.availableDays.length > 0
            ? fallbackAsg.availableDays
            : ['Mon', 'Wed', 'Fri'],
      }),
    ];
  }

  const groups = new Map();

  active.forEach((s) => {
    const rec = s.recurrenceType || 'WEEKLY';
    const startMin = Number(s.startMinute ?? 600);
    const endMin = Number(s.endMinute ?? 780);
    const cap = Number(s.slotCapacity || 25);
    const feeKey = s.consultationFeePaise != null ? String(Math.round(Number(s.consultationFeePaise) / 100)) : '';
    const dateIso = s.specificDate ? String(s.specificDate).slice(0, 10) : '';

    let key = '';
    if (rec === 'DAILY') {
      key = `DAILY|${startMin}|${endMin}|${cap}|${feeKey}`;
    } else if (rec === 'MONTHLY_WEEK_DAY') {
      key = `MONTHLY|${Number(s.dayOfWeek ?? 6)}|${startMin}|${endMin}|${cap}|${feeKey}`;
    } else if (rec === 'SPECIFIC_DATE') {
      key = `SPECIFIC|${dateIso}|${startMin}|${endMin}|${cap}|${feeKey}`;
    } else {
      key = `WEEKLY|${startMin}|${endMin}|${cap}|${feeKey}`;
    }

    if (!groups.has(key)) {
      groups.set(key, {
        rec,
        startMin,
        endMin,
        cap,
        fee: feeKey,
        dayNums: new Set(),
        weekNums: new Set(),
        specificDate: dateIso,
      });
    }
    const g = groups.get(key);
    if (s.dayOfWeek != null && !Number.isNaN(Number(s.dayOfWeek))) g.dayNums.add(Number(s.dayOfWeek));
    if (s.weekOfMonth != null && !Number.isNaN(Number(s.weekOfMonth))) g.weekNums.add(Number(s.weekOfMonth));
  });

  return Array.from(groups.values())
    .sort((a, b) => a.startMin - b.startMin)
    .map((g) => {
      const startTime = formatMinutesTo12h(g.startMin);
      const endTime = formatMinutesTo12h(g.endMin);
      const maxCapacity = String(g.cap || 25);

      if (g.rec === 'DAILY') {
        return createDefaultSlotRule({
          startTime,
          endTime,
          maxCapacity,
          fee: g.fee,
          scheduleType: 'DAILY',
        });
      }
      if (g.rec === 'MONTHLY_WEEK_DAY') {
        const dNum = Array.from(g.dayNums)[0] ?? 6;
        const weeks = Array.from(g.weekNums)
          .sort((a, b) => a - b)
          .map((w) => WEEK_LABELS[w])
          .filter(Boolean);
        return createDefaultSlotRule({
          startTime,
          endTime,
          maxCapacity,
          fee: g.fee,
          scheduleType: 'MONTHLY_SPECIFIC_WEEKDAY',
          monthlyWeeks: weeks.length > 0 ? weeks : ['Week 1'],
          monthlyWeekday: FULL_SUN0[dNum] || 'Saturday',
        });
      }
      if (g.rec === 'SPECIFIC_DATE') {
        return createDefaultSlotRule({
          startTime,
          endTime,
          maxCapacity,
          fee: g.fee,
          scheduleType: 'SPECIFIC_DATE_EXCEPTION',
          exceptionDate: g.specificDate || '',
        });
      }

      // WEEKLY
      const orderedDays = SLOT_WEEKDAYS.filter((lbl) => g.dayNums.has(dayIdx(lbl)));
      return createDefaultSlotRule({
        startTime,
        endTime,
        maxCapacity,
        fee: g.fee,
        scheduleType: 'WEEKLY_CUSTOM',
        weeklyCustomDays: orderedDays.length > 0 ? orderedDays : ['Mon', 'Wed', 'Fri'],
      });
    });
};

export const SlotScheduleEditor = ({
  slots = [],
  onChange,
  defaultFee = '500',
  defaultCapacity = '25',
  compact = false,
}) => {
  const updateSlot = (idx, patch) => {
    onChange(slots.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
  };

  const addSlot = () => {
    const nextTimes =
      slots.length === 1
        ? { startTime: '05:00 PM', endTime: '07:00 PM' }
        : slots.length === 2
        ? { startTime: '07:30 PM', endTime: '09:00 PM' }
        : { startTime: '09:00 AM', endTime: '11:00 AM' };

    onChange([
      ...slots,
      createDefaultSlotRule({
        ...nextTimes,
        maxCapacity: String(defaultCapacity || 25),
        fee: '',
        scheduleType: 'WEEKLY_CUSTOM',
        weeklyCustomDays: ['Tue', 'Thu', 'Sat'],
      }),
    ]);
  };

  const duplicateSlot = (idx) => {
    const src = slots[idx];
    if (!src) return;
    const usedDays = new Set(src.weeklyCustomDays || []);
    const altDays = SLOT_WEEKDAYS.filter((d) => !usedDays.has(d)).slice(0, 2);
    const copy = {
      ...src,
      weeklyCustomDays:
        src.scheduleType === 'WEEKLY_CUSTOM' && altDays.length > 0 ? altDays : [...(src.weeklyCustomDays || [])],
      monthlyWeeks: [...(src.monthlyWeeks || [])],
    };
    const next = [...slots];
    next.splice(idx + 1, 0, copy);
    onChange(next);
  };

  const removeSlot = (idx) => {
    if (slots.length <= 1) return;
    onChange(slots.filter((_, i) => i !== idx));
  };

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-surface-warm/50 border border-brandBorder-subtle space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold text-forest-900 uppercase tracking-wider flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-forest-700" />
            <span>
              Consultation Slots &amp; Independent Rules ({slots.length} {slots.length > 1 ? 'Slots' : 'Slot'})
            </span>
          </h3>
          <p className="text-[11px] text-brandText-secondary mt-0.5">
            Each slot can have its own schedule (Monthly, Weekly, Different Days, or Specific Date), clock timing, capacity &amp; fee.
          </p>
        </div>

        <button
          type="button"
          onClick={addSlot}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-forest-700 hover:bg-forest-800 text-white text-xs font-bold shadow-sm transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Another Slot</span>
        </button>
      </div>

      <div className={`space-y-3.5 ${compact ? 'max-h-[52vh] overflow-y-auto pr-1' : ''}`}>
        {slots.map((slotItem, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl bg-surface-pure border border-brandBorder-subtle shadow-sm space-y-3.5"
          >
            {/* Card Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-brandBorder-light">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-forest-800 text-white text-[11px] font-extrabold">
                  Slot {idx + 1}
                </span>
                <span className="text-[11px] font-semibold text-forest-800 bg-forest-50 border border-forest-100 px-2.5 py-0.5 rounded-full">
                  {summarizeSingleSlot(slotItem, defaultFee)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => duplicateSlot(idx)}
                  title="Duplicate Slot (easy to set different days/time)"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-forest-700 hover:bg-forest-50 border border-brandBorder-subtle text-[11px] font-bold transition-colors"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </button>
                {slots.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeSlot(idx)}
                    title="Remove Slot"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200 text-[11px] font-bold transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>

            {/* Row 1: Clock Start, Clock End, Capacity, Slot Fee */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-brandText-secondary">
                  Start Time *
                </label>
                <ClockTimePicker
                  compact={compact}
                  label={`Slot ${idx + 1} • Start Time`}
                  value={slotItem.startTime}
                  onChange={(val) => updateSlot(idx, { startTime: val })}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-brandText-secondary">
                  End Time *
                </label>
                <ClockTimePicker
                  compact={compact}
                  label={`Slot ${idx + 1} • End Time`}
                  value={slotItem.endTime}
                  onChange={(val) => updateSlot(idx, { endTime: val })}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-brandText-secondary flex items-center gap-1">
                  <Users className="w-3 h-3 text-forest-700" />
                  <span>Slot Capacity *</span>
                </label>
                <input
                  type="number"
                  min="1"
                  max="200"
                  value={slotItem.maxCapacity ?? defaultCapacity}
                  onChange={(e) => updateSlot(idx, { maxCapacity: e.target.value })}
                  placeholder="25"
                  className="w-full px-3 py-2 text-xs font-mono font-bold text-forest-900 bg-surface-warm/40 border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-brandText-secondary flex items-center gap-1">
                  <Coins className="w-3 h-3 text-forest-700" />
                  <span>Slot Fee (₹)</span>
                </label>
                <input
                  type="number"
                  min="0"
                  value={slotItem.fee ?? ''}
                  onChange={(e) => updateSlot(idx, { fee: e.target.value })}
                  placeholder={`Default ₹${defaultFee || 500}`}
                  className="w-full px-3 py-2 text-xs font-mono font-bold text-forest-900 bg-surface-warm/40 border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                />
              </div>
            </div>

            {/* Row 2: Per-Slot Schedule Recurrence & Days/Weeks/Date */}
            <div className="p-3 rounded-xl bg-surface-warm/50 border border-brandBorder-light space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <label className="text-[11px] font-bold text-forest-900 flex items-center gap-1.5 whitespace-nowrap">
                  <CalendarDays className="w-3.5 h-3.5 text-forest-700" />
                  <span>Slot {idx + 1} Repeat Pattern:</span>
                </label>
                <select
                  value={slotItem.scheduleType || 'WEEKLY_CUSTOM'}
                  onChange={(e) => updateSlot(idx, { scheduleType: e.target.value })}
                  className="w-full sm:w-64 px-3 py-1.5 text-xs font-bold text-forest-900 bg-surface-pure border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
                >
                  <option value="WEEKLY_CUSTOM">Weekly (Custom Days)</option>
                  <option value="WEEKLY_SPECIFIC_DAY">Weekly (Single Day)</option>
                  <option value="MONTHLY_SPECIFIC_WEEKDAY">Monthly (Specific Weekday)</option>
                  <option value="DAILY">Daily (Mon – Sun)</option>
                  <option value="SPECIFIC_DATE_EXCEPTION">Specific Date (One-off)</option>
                </select>
              </div>

              {/* WEEKLY_CUSTOM */}
              {(slotItem.scheduleType || 'WEEKLY_CUSTOM') === 'WEEKLY_CUSTOM' && (
                <div className="flex flex-wrap gap-1.5">
                  {SLOT_WEEKDAYS.map((day) => {
                    const active = (slotItem.weeklyCustomDays || []).includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => {
                          const cur = slotItem.weeklyCustomDays || [];
                          const next = active ? cur.filter((d) => d !== day) : [...cur, day];
                          updateSlot(idx, { weeklyCustomDays: next });
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                          active
                            ? 'bg-forest-700 text-white border-forest-700 shadow-sm'
                            : 'bg-surface-pure text-forest-800 border-brandBorder-subtle hover:border-forest-400'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* WEEKLY_SPECIFIC_DAY */}
              {slotItem.scheduleType === 'WEEKLY_SPECIFIC_DAY' && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-brandText-secondary">Every:</span>
                  <select
                    value={slotItem.weeklySpecificDay || 'Wednesday'}
                    onChange={(e) => updateSlot(idx, { weeklySpecificDay: e.target.value })}
                    className="px-3 py-1.5 text-xs font-bold text-forest-900 bg-surface-pure border border-brandBorder-subtle rounded-xl"
                  >
                    {SLOT_FULL_WEEKDAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* MONTHLY_SPECIFIC_WEEKDAY */}
              {slotItem.scheduleType === 'MONTHLY_SPECIFIC_WEEKDAY' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-brandText-secondary mr-1">Weeks:</span>
                    {SLOT_MONTH_WEEKS.map((wk) => {
                      const active = (slotItem.monthlyWeeks || []).includes(wk);
                      return (
                        <button
                          key={wk}
                          type="button"
                          onClick={() => {
                            const cur = slotItem.monthlyWeeks || [];
                            const next = active ? cur.filter((w) => w !== wk) : [...cur, wk];
                            updateSlot(idx, { monthlyWeeks: next });
                          }}
                          className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition-all ${
                            active
                              ? 'bg-forest-700 text-white border-forest-700 shadow-sm'
                              : 'bg-surface-pure text-forest-800 border-brandBorder-subtle hover:border-forest-400'
                          }`}
                        >
                          {wk}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-brandText-secondary">Weekday:</span>
                    <select
                      value={slotItem.monthlyWeekday || 'Saturday'}
                      onChange={(e) => updateSlot(idx, { monthlyWeekday: e.target.value })}
                      className="px-3 py-1.5 text-xs font-bold text-forest-900 bg-surface-pure border border-brandBorder-subtle rounded-xl"
                    >
                      {SLOT_FULL_WEEKDAYS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* SPECIFIC_DATE_EXCEPTION */}
              {slotItem.scheduleType === 'SPECIFIC_DATE_EXCEPTION' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-brandText-secondary">Session Date:</span>
                  <input
                    type="date"
                    value={slotItem.exceptionDate || ''}
                    onChange={(e) => updateSlot(idx, { exceptionDate: e.target.value })}
                    className="px-3 py-1.5 text-xs font-bold text-forest-900 bg-surface-pure border border-brandBorder-subtle rounded-xl"
                  />
                </div>
              )}

              {/* DAILY */}
              {slotItem.scheduleType === 'DAILY' && (
                <p className="text-[11px] font-medium text-emerald-800">
                  Active every day of the week (Mon – Sun) at {slotItem.startTime} – {slotItem.endTime}.
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SlotScheduleEditor;
