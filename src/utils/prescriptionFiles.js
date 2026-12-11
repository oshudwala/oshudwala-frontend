/**
 * Resolve one or more prescription files (Cloudinary keys, URLs, or data URIs)
 * into a normalized array for multi-file preview and carousel navigation.
 */
export const resolvePrescriptionFileUrl = (fileOrString) => {
  if (!fileOrString) return '';
  if (typeof fileOrString === 'string') {
    const rawStr = fileOrString.trim();
    if (!rawStr) return '';
    if (
      rawStr.startsWith('http://') ||
      rawStr.startsWith('https://') ||
      rawStr.startsWith('data:') ||
      rawStr.startsWith('blob:') ||
      rawStr.startsWith('/')
    ) {
      return rawStr;
    }
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'hnqmsca4';
    return `https://res.cloudinary.com/${cloudName}/image/upload/${rawStr}`;
  }

  const raw = String(
    fileOrString.url || fileOrString.fileUrl || fileOrString.storageKey || ''
  ).trim();
  if (!raw) return '';

  if (
    raw.startsWith('http://') ||
    raw.startsWith('https://') ||
    raw.startsWith('data:') ||
    raw.startsWith('blob:')
  ) {
    return raw;
  }

  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'hnqmsca4';
  return `https://res.cloudinary.com/${cloudName}/image/upload/${raw}`;
};

export const resolvePrescriptionFiles = (filesInput, fallbackUrl = '') => {
  const list = Array.isArray(filesInput) ? filesInput : [];
  const normalized = list
    .map((f, idx) => {
      const url = resolvePrescriptionFileUrl(f);
      if (!url) return null;
      const mimeType = typeof f === 'object' ? f?.mimeType || '' : '';
      const isPdf =
        mimeType === 'application/pdf' ||
        url.toLowerCase().split('?')[0].endsWith('.pdf') ||
        url.startsWith('data:application/pdf');
      return {
        id: (typeof f === 'object' && f?.id) || `rx-file-${idx}`,
        url,
        mimeType: mimeType || (isPdf ? 'application/pdf' : 'image/jpeg'),
        isPdf,
        name:
          (typeof f === 'object' && (f?.name || f?.fileName)) ||
          `Document ${idx + 1}${isPdf ? '.pdf' : ''}`,
        sizeBytes: typeof f === 'object' ? f?.sizeBytes || null : null,
      };
    })
    .filter(Boolean);

  if (normalized.length === 0 && fallbackUrl) {
    const resolvedFallback = resolvePrescriptionFileUrl(fallbackUrl);
    if (resolvedFallback) {
      const isPdf =
        resolvedFallback.toLowerCase().split('?')[0].endsWith('.pdf') ||
        resolvedFallback.startsWith('data:application/pdf');
      normalized.push({
        id: 'rx-file-0',
        url: resolvedFallback,
        mimeType: isPdf ? 'application/pdf' : 'image/jpeg',
        isPdf,
        name: isPdf ? 'Document 1.pdf' : 'Document 1',
        sizeBytes: null,
      });
    }
  }

  return normalized;
};
