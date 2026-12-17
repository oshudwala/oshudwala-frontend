import apiClient from '../../services/api/client';
import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  Image as ImageIcon,
  X,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Crop,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';

const CROP_DIMENSIONS = {
  square: { frameW: 260, frameH: 260, outW: 480, outH: 480 },
  banner: { frameW: 320, frameH: 180, outW: 800, outH: 450 },
  video: { frameW: 320, frameH: 180, outW: 800, outH: 450 },
};


const detectCloudinaryFolder = (explicitFolder, labelText = '') => {
  if (explicitFolder) return explicitFolder;
  const ctx = (String(labelText) + ' ' + (typeof window !== 'undefined' ? window.location.pathname : '')).toLowerCase();
  if (ctx.includes('doctor')) return 'doctor';
  if (ctx.includes('clinic')) return 'clinic';
  if (ctx.includes('pharmacy') || ctx.includes('store') || ctx.includes('facility')) return 'pharmacy';
  if (ctx.includes('rider') || ctx.includes('delivery')) return 'rider';
  if (ctx.includes('banner') || ctx.includes('promo') || ctx.includes('offer')) return 'promotion';
  if (ctx.includes('product') || ctx.includes('medicine') || ctx.includes('catalog')) return 'product';
  if (ctx.includes('category')) return 'category';
  if (ctx.includes('profile') || ctx.includes('avatar')) return 'profile';
  return 'general';
};

const dataUrlToBlob = (dataUrl) => {
  const [header, base64] = dataUrl.split(',');
  const mime = (header.match(/:(.*?);/) || [])[1] || 'image/jpeg';
  const binary = atob(base64);
  const arr = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
  return new Blob([arr], { type: mime });
};

const uploadImageToCloudinary = async (dataUrl, explicitFolder, labelText) => {
  const blob = dataUrlToBlob(dataUrl);
  const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg';
  const formData = new FormData();
  formData.append('file', blob, `upload_${Date.now()}.${ext}`);
  formData.append('folder', detectCloudinaryFolder(explicitFolder, labelText));

  const res = await apiClient.post('/uploads', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  const payload = res?.data?.data || res?.data || {};
  return payload.url || payload.secure_url || dataUrl;
};

export const ImageDropzone = ({
  value = '',
  onChange,
  label = 'Upload Image',
  description = 'Drag & drop image here or browse from device (PNG, JPG, WEBP, SVG)',
  aspectRatio = 'square', // 'square' | 'video' | 'banner'
  className = '',
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState('');
  const [showUrlFallback, setShowUrlFallback] = useState(false);
  const fileInputRef = useRef(null);

  // Cropper Modal State
  const [cropSrc, setCropSrc] = useState(null);
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const cropImgRef = useRef(null);

  const dims = CROP_DIMENSIONS[aspectRatio] || CROP_DIMENSIONS.square;

  const getBaseScale = (natW, natH) => {
    if (!natW || !natH) return 1;
    // Cover the crop frame completely at zoom = 1
    return Math.max(dims.frameW / natW, dims.frameH / natH);
  };

  const clampOffset = (ox, oy, currentZoom, natW, natH) => {
    const scale = getBaseScale(natW, natH) * currentZoom;
    const dispW = natW * scale;
    const dispH = natH * scale;
    const maxX = Math.max(0, (dispW - dims.frameW) / 2);
    const maxY = Math.max(0, (dispH - dims.frameH) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, ox)),
      y: Math.min(maxY, Math.max(-maxY, oy)),
    };
  };

  const openCropper = (dataUrl) => {
    setCropSrc(dataUrl);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNaturalSize({ w: 0, h: 0 });
  };

  const handleCropImageLoad = (e) => {
    const { naturalWidth, naturalHeight } = e.target;
    setNaturalSize({ w: naturalWidth, h: naturalHeight });
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    setIsPanning(true);
    panStartRef.current = { x: clientX, y: clientY, ox: offset.x, oy: offset.y };
  };

  useEffect(() => {
    if (!isPanning) return;

    const handleMove = (e) => {
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const dx = clientX - panStartRef.current.x;
      const dy = clientY - panStartRef.current.y;
      setOffset(
        clampOffset(
          panStartRef.current.ox + dx,
          panStartRef.current.oy + dy,
          zoom,
          naturalSize.w,
          naturalSize.h
        )
      );
    };

    const handleUp = () => setIsPanning(false);

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    window.addEventListener('touchmove', handleMove, { passive: false });
    window.addEventListener('touchend', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
      window.removeEventListener('touchmove', handleMove);
      window.removeEventListener('touchend', handleUp);
    };
  }, [isPanning, zoom, naturalSize]);

  const handleZoomChange = (newZoom) => {
    const z = Math.min(3, Math.max(1, Number(newZoom)));
    setZoom(z);
    setOffset((prev) => clampOffset(prev.x, prev.y, z, naturalSize.w, naturalSize.h));
  };

  const handleConfirmCrop = () => {
    const img = cropImgRef.current;
    if (!img || !naturalSize.w || !naturalSize.h) return;

    const scale = getBaseScale(naturalSize.w, naturalSize.h) * zoom;
    const dispW = naturalSize.w * scale;
    const dispH = naturalSize.h * scale;

    // Top-left of displayed image relative to crop frame top-left
    const imgLeft = (dims.frameW - dispW) / 2 + offset.x;
    const imgTop = (dims.frameH - dispH) / 2 + offset.y;

    // Map crop frame (0,0 -> frameW,frameH) back to natural image coordinates
    const sx = Math.max(0, -imgLeft / scale);
    const sy = Math.max(0, -imgTop / scale);
    const sWidth = Math.min(naturalSize.w - sx, dims.frameW / scale);
    const sHeight = Math.min(naturalSize.h - sy, dims.frameH / scale);

    const canvas = document.createElement('canvas');
    canvas.width = dims.outW;
    canvas.height = dims.outH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, dims.outW, dims.outH);
    ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, dims.outW, dims.outH);

    let compressed = canvas.toDataURL('image/jpeg', 0.8);
    if (compressed.length > 60 * 1024) {
      compressed = canvas.toDataURL('image/jpeg', 0.65);
    }
    if (compressed.length > 80 * 1024) {
      compressed = canvas.toDataURL('image/jpeg', 0.52);
    }

    setCropSrc(null);
    uploadImageToCloudinary(compressed, typeof folder !== 'undefined' ? folder : undefined, typeof label !== 'undefined' ? label : '')
      .then((cloudUrl) => {
        onChange?.(cloudUrl);
      })
      .catch((uploadErr) => {
        console.error('Cloudinary upload failed:', uploadErr);
        setError('Cloud upload failed. Please try again.');
      });
  };

  const processFile = async (file) => {
    setError('');
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please upload an image file (PNG, JPG, WEBP, SVG, etc.).');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('Image file size must be less than 10MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target.result;
      if (file.type === 'image/svg+xml') {
        onChange?.(result);
      } else {
        openCropper(result);
      }
    };
    reader.onerror = () => setError('Failed to read image file.');
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = '';
  };

  const aspectClasses = {
    square: 'h-32 w-32',
    video: 'h-32 w-56',
    banner: 'h-32 w-full',
  };

  const previewScale = getBaseScale(naturalSize.w, naturalSize.h) * zoom;

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-brandText-main">
          {label}
        </label>
        <button
          type="button"
          onClick={() => setShowUrlFallback((prev) => !prev)}
          className="text-[11px] font-semibold text-forest-700 hover:underline cursor-pointer"
        >
          {showUrlFallback ? 'Use File Upload' : 'Or Paste Image URL'}
        </button>
      </div>

      {showUrlFallback ? (
        <div className="space-y-2">
          <input
            type="url"
            value={value || ''}
            onChange={(e) => onChange?.(e.target.value)}
            placeholder="https://example.com/image.jpg"
            className="w-full px-3 py-2 text-xs bg-surface-warm border border-brandBorder-subtle rounded-xl focus:outline-none focus:border-forest-500"
          />
        </div>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !value && fileInputRef.current?.click()}
          className={`relative rounded-2xl border-2 border-dashed transition-all p-3.5 ${
            isDragging
              ? 'border-forest-600 bg-forest-50/70'
              : 'border-brandBorder-subtle bg-surface-warm/60 hover:border-forest-400'
          } ${!value ? 'cursor-pointer' : ''}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {value ? (
            <div className="flex items-center gap-3.5">
              <div
                className={`relative rounded-xl overflow-hidden border border-brandBorder-subtle bg-white flex-shrink-0 ${
                  aspectClasses[aspectRatio] || aspectClasses.square
                }`}
              >
                <img
                  src={value}
                  alt="Preview"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                  <span>Photo Ready</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      fileInputRef.current?.click();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-forest-700 hover:bg-forest-800 text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Change
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      openCropper(value);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-forest-50 hover:bg-forest-100 text-forest-800 border border-forest-200 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <Crop className="w-3 h-3" />
                    Crop
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (fileInputRef.current) fileInputRef.current.value = '';
                      setError('');
                      setCropSrc('');
                      onChange?.('');
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-4 text-center space-y-1.5">
              <div className="w-10 h-10 rounded-full bg-forest-50 text-forest-700 flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-forest-900">
                Click to upload or drag & drop
              </p>
              <p className="text-[11px] text-brandText-muted max-w-xs">
                {description}
              </p>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-1.5 text-xs text-rose-600 font-semibold">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: INTERACTIVE PHOTO CROP & ZOOM                           */}
      {/* ============================================================== */}
      {cropSrc && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-forest-950/75 backdrop-blur-sm"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-md bg-surface-pure rounded-3xl p-5 shadow-floating border border-brandBorder-subtle space-y-4 animate-scale-up">
            <div className="flex items-center justify-between pb-2.5 border-b border-brandBorder-subtle">
              <div className="flex items-center gap-2">
                <Crop className="w-4 h-4 text-forest-700" />
                <h3 className="font-heading font-extrabold text-sm text-forest-900">
                  Crop & Adjust Photo
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                className="p-1 text-brandText-muted hover:text-forest-700 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-[11px] text-brandText-secondary text-center">
              Drag photo to reposition &bull; Use slider below to zoom
            </p>

            {/* Crop Frame */}
            <div className="flex items-center justify-center">
              <div
                onMouseDown={handlePointerDown}
                onTouchStart={handlePointerDown}
                style={{ width: dims.frameW, height: dims.frameH }}
                className={`relative overflow-hidden bg-forest-950/90 border-2 border-forest-600 shadow-inner select-none touch-none ${
                  isPanning ? 'cursor-grabbing' : 'cursor-grab'
                } ${aspectRatio === 'square' ? 'rounded-2xl' : 'rounded-xl'}`}
              >
                <img
                  ref={cropImgRef}
                  src={cropSrc}
                  alt="Crop preview"
                  crossOrigin="anonymous"
                  onLoad={handleCropImageLoad}
                  draggable={false}
                  style={{
                    width: naturalSize.w ? naturalSize.w * previewScale : 'auto',
                    height: naturalSize.h ? naturalSize.h * previewScale : 'auto',
                    transform: `translate(${offset.x}px, ${offset.y}px)`,
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    marginLeft: naturalSize.w ? -(naturalSize.w * previewScale) / 2 : 0,
                    marginTop: naturalSize.h ? -(naturalSize.h * previewScale) / 2 : 0,
                    maxWidth: 'none',
                  }}
                />
                {/* Subtle rule-of-thirds grid overlay */}
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  <div className="border-r border-b border-white/25" />
                  <div className="border-r border-b border-white/25" />
                  <div className="border-b border-white/25" />
                  <div className="border-r border-b border-white/25" />
                  <div className="border-r border-b border-white/25" />
                  <div className="border-b border-white/25" />
                  <div className="border-r border-white/25" />
                  <div className="border-r border-white/25" />
                  <div />
                </div>
              </div>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-3 px-2">
              <button
                type="button"
                onClick={() => handleZoomChange(zoom - 0.15)}
                className="p-1.5 rounded-lg bg-surface-warm hover:bg-forest-50 text-forest-800 cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <input
                type="range"
                min="1"
                max="3"
                step="0.05"
                value={zoom}
                onChange={(e) => handleZoomChange(e.target.value)}
                className="flex-1 accent-forest-700 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => handleZoomChange(zoom + 0.15)}
                className="p-1.5 rounded-lg bg-surface-warm hover:bg-forest-50 text-forest-800 cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className="p-1.5 rounded-lg bg-surface-warm hover:bg-forest-50 text-brandText-secondary cursor-pointer"
                title="Reset"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-brandBorder-subtle">
              <button
                type="button"
                onClick={() => setCropSrc(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-brandText-secondary bg-surface-warm hover:bg-forest-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmCrop}
                className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-forest-700 hover:bg-forest-800 shadow-sm cursor-pointer"
              >
                Crop & Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ImageDropzone;
