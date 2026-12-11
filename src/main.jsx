// One-time cleanup of legacy localStorage base64 image caches (keeps auth tokens intact)
try {
  if (!localStorage.getItem('oshud_media_cleanup_v2')) {
    const exactKeys = [
      'oshud_doctor_images',
      'oshud_facility_images',
      'oshud_clinic_images',
      'oshud_pharmacy_images',
      'oshud_rider_images',
      'oshud_banner_images',
      'oshud_product_images',
      'oshud_category_images',
    ];
    exactKeys.forEach((k) => localStorage.removeItem(k));

    // Also sweep any other cached key holding heavy base64 images (skip auth/session keys)
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k || /token|auth|session|user/i.test(k)) continue;
      const val = localStorage.getItem(k) || '';
      if (val.includes('data:image/') && val.includes(';base64,')) {
        localStorage.removeItem(k);
      }
    }
    localStorage.setItem('oshud_media_cleanup_v2', '1');
  }
} catch {}

window.addEventListener('vite:preloadError', () => {
  const key = 'ow_vite_preload_reload';
  if (!sessionStorage.getItem(key)) {
    sessionStorage.setItem(key, '1');
    window.location.reload();
  }
});
window.addEventListener('load', () => {
  sessionStorage.removeItem('ow_vite_preload_reload');
  sessionStorage.removeItem('ow_chunk_reload_once');
});

import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
