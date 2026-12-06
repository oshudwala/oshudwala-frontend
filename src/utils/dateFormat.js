const IST_TZ = 'Asia/Kolkata';

const parseValidDate = (value) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const formatOrderDateTimeIST = (value, fallback = '') => {
  const d = parseValidDate(value);
  if (!d) return fallback;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: IST_TZ,
  });
};

export const formatOrderDateIST = (value, fallback = '') => {
  const d = parseValidDate(value);
  if (!d) return fallback;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: IST_TZ,
  });
};

export const formatOrderShortDateIST = (value, fallback = '') => {
  const d = parseValidDate(value);
  if (!d) return fallback;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: IST_TZ,
  });
};

export const formatOrderTimeIST = (value, fallback = '') => {
  const d = parseValidDate(value);
  if (!d) return fallback;
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: IST_TZ,
  });
};
