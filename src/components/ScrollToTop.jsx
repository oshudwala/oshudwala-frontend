import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

const forceScrollTop = () => {
  const html = document.documentElement;
  const body = document.body;
  const root = document.getElementById('root');

  // Temporarily disable CSS smooth scrolling so mobile browsers jump instantly
  const prevHtmlBehavior = html.style.scrollBehavior;
  const prevBodyBehavior = body.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  body.style.scrollBehavior = 'auto';

  // Blur focused elements so mobile browsers don't auto-scroll back to tapped link/input
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }

  window.scrollTo(0, 0);
  html.scrollTop = 0;
  body.scrollTop = 0;
  if (root) root.scrollTop = 0;

  // Reset every scrollable container on the page (mobile drawers, admin/patient layouts)
  const nodes = document.querySelectorAll('main, section, div, aside');
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    if (el.scrollTop > 0) {
      el.scrollTop = 0;
    }
  }

  html.style.scrollBehavior = prevHtmlBehavior;
  body.style.scrollBehavior = prevBodyBehavior;
};

export default function ScrollToTop() {
  const { pathname, search, hash, key } = useLocation();

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const onPopState = () => {
      forceScrollTop();
      setTimeout(forceScrollTop, 60);
    };
    window.addEventListener('popstate', onPopState);
    const onLinkClick = (e) => {
      const a = e.target?.closest?.('a[href]');
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (href.startsWith('/') && !href.includes('#')) {
        forceScrollTop();
        setTimeout(forceScrollTop, 60);
      }
    };
    document.addEventListener('click', onLinkClick, true);
    return () => {
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('click', onLinkClick, true);
    };
  }, []);

  useLayoutEffect(() => {
    forceScrollTop();
    const raf1 = requestAnimationFrame(forceScrollTop);
    const raf2 = requestAnimationFrame(() => requestAnimationFrame(forceScrollTop));
    const t1 = setTimeout(forceScrollTop, 60);
    const t2 = setTimeout(forceScrollTop, 180);
    const t3 = setTimeout(forceScrollTop, 350);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [pathname, search, hash, key]);

  return null;
}
