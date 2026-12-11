import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCw,
  FileText,
  ExternalLink,
  Download,
} from 'lucide-react';
import { resolvePrescriptionFiles } from '../../utils/prescriptionFiles';

export const MultiPrescriptionViewer = ({
  files = [],
  fallbackUrl = '',
  resetKey = '',
  dark = false,
  heightClass = 'min-h-[450px] max-h-[540px]',
  showZoomControls = true,
  allowDownload = false,
}) => {
  const normalizedFiles = resolvePrescriptionFiles(files, fallbackUrl);
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
    setZoomLevel(1);
    setRotation(0);
    setImgError(false);
  }, [resetKey, normalizedFiles.length]);

  const safeIndex = normalizedFiles.length > 0 ? Math.min(activeIndex, normalizedFiles.length - 1) : 0;
  const activeFile = normalizedFiles[safeIndex] || null;
  const hasMultiple = normalizedFiles.length > 1;

  const handlePrev = () => {
    if (!hasMultiple) return;
    setZoomLevel(1);
    setRotation(0);
    setActiveIndex((prev) => (prev - 1 + normalizedFiles.length) % normalizedFiles.length);
  };

  const handleNext = () => {
    if (!hasMultiple) return;
    setZoomLevel(1);
    setRotation(0);
    setActiveIndex((prev) => (prev + 1) % normalizedFiles.length);
  };

  if (!activeFile) {
    return (
      <div
        className={`rounded-2xl border border-brandBorder-subtle p-8 text-center flex flex-col items-center justify-center ${
          dark ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-500'
        } ${heightClass}`}
      >
        <FileText className="w-10 h-10 mb-2 opacity-60" />
        <p className="text-xs font-medium">No scanned document attached for this prescription.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Toolbar if zoom / multi-file controls enabled */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-warm border border-brandBorder-subtle text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-forest-900">
            File {safeIndex + 1} of {normalizedFiles.length}
          </span>
          {hasMultiple && (
            <div className="inline-flex items-center gap-1 ml-1">
              <button
                type="button"
                onClick={handlePrev}
                className="p-1 rounded-lg bg-surface-pure border border-brandBorder-subtle text-forest-800 hover:bg-forest-50 transition-colors"
                title="Previous file"
                aria-label="Previous file"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="p-1 rounded-lg bg-surface-pure border border-brandBorder-subtle text-forest-800 hover:bg-forest-50 transition-colors"
                title="Next file"
                aria-label="Next file"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {showZoomControls && !activeFile.isPdf && (
            <>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(0.75, z - 0.25))}
                className="p-1 rounded-lg bg-surface-pure border border-brandBorder-subtle text-forest-800 hover:bg-forest-50 transition-colors"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono font-bold px-1.5 text-forest-900">
                {Math.round(zoomLevel * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(2.5, z + 0.25))}
                className="p-1 rounded-lg bg-surface-pure border border-brandBorder-subtle text-forest-800 hover:bg-forest-50 transition-colors"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="p-1 rounded-lg bg-surface-pure border border-brandBorder-subtle text-forest-800 hover:bg-forest-50 transition-colors"
                title="Rotate 90°"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <a
            href={activeFile.url}
            target="_blank"
            rel="noreferrer"
            {...(allowDownload ? { download: true } : {})}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-pure border border-brandBorder-subtle text-[11px] font-bold text-forest-800 hover:bg-forest-50 transition-colors"
          >
            {allowDownload ? (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
              </>
            ) : (
              <>
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open</span>
              </>
            )}
          </a>
        </div>
      </div>

      {/* Main Viewer Stage with Overlaid Left/Right Arrows */}
      <div
        className={`relative rounded-2xl overflow-hidden border border-brandBorder-subtle flex items-center justify-center p-3 ${
          dark ? 'bg-slate-900/95' : 'bg-slate-100'
        } ${heightClass}`}
      >
        {activeFile.isPdf ? (
          <iframe
            src={
              activeFile.url.startsWith('http://') || activeFile.url.startsWith('https://')
                ? `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(activeFile.url)}`
                : activeFile.url
            }
            title={`Prescription Document ${safeIndex + 1}`}
            className="w-full h-[440px] rounded-xl bg-white"
          />
        ) : (
          <div className="overflow-auto max-w-full max-h-full flex items-center justify-center">
            <div
              style={{
                transform: `scale(${zoomLevel}) rotate(${rotation}deg)`,
                transition: 'transform 0.2s ease-in-out',
              }}
              className="rounded-lg overflow-hidden max-w-full"
            >
              {imgError ? (
                <div className="p-6 text-center bg-white rounded-xl border border-slate-200 max-w-sm">
                  <p className="text-xs font-bold text-slate-700 mb-2">Preview could not be loaded inline</p>
                  <a
                    href={activeFile.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest-700 text-white text-xs font-bold hover:bg-forest-800"
                  >
                    Open Original File
                  </a>
                </div>
              ) : (
                <img
                  src={activeFile.url}
                  alt={`Prescription Document ${safeIndex + 1}`}
                  onError={() => setImgError(true)}
                  className="max-h-[480px] max-w-full object-contain rounded select-none shadow-md bg-white"
                />
              )}
            </div>
          </div>
        )}

        {hasMultiple && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-forest-900 border border-slate-200 shadow-lg flex items-center justify-center transition-transform hover:scale-105 z-10"
              title="Previous Prescription File"
              aria-label="Previous Prescription File"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-forest-900 border border-slate-200 shadow-lg flex items-center justify-center transition-transform hover:scale-105 z-10"
              title="Next Prescription File"
              aria-label="Next Prescription File"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* File Selector Strip when multiple files exist */}
      {hasMultiple && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {normalizedFiles.map((f, idx) => {
            const isActive = idx === safeIndex;
            return (
              <button
                key={f.id || idx}
                type="button"
                onClick={() => {
                  setActiveIndex(idx);
                  setZoomLevel(1);
                  setRotation(0);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold shrink-0 transition-all ${
                  isActive
                    ? 'bg-forest-800 text-white border-forest-800 shadow-xs'
                    : 'bg-surface-warm text-forest-900 border-brandBorder-subtle hover:bg-forest-50'
                }`}
              >
                {f.isPdf ? (
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <img
                    src={f.url}
                    alt=""
                    className="w-5 h-5 rounded object-cover border border-white/30 shrink-0"
                  />
                )}
                <span>Page {idx + 1}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MultiPrescriptionViewer;
