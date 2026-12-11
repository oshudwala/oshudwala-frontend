// Clear legacy localStorage image caches so only Cloudinary URLs are used
try {
  localStorage.removeItem('oshud_doctor_images');
  localStorage.removeItem('oshud_facility_images');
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
