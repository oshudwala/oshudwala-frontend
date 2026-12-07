import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';

const forceScrollTop = () => {
  const html = document.documentElement;
  const body = document.body;
  const root = document.getElementById('root');

  const prevHtmlBehavior = html.style.scrollBehavior;
  const prevBodyBehavior = body.style.scrollBehavior;
  html.style.scrollBehavior = 'auto';
  body.style.scrollBehavior = 'auto';

  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }

  window.scrollTo(0, 0);
  html.scrollTop = 0;
  body.scrollTop = 0;
  if (root) root.scrollTop = 0;

  const nodes = document.querySelectorAll('main, section, div, aside');
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].scrollTop > 0) {
      nodes[i].scrollTop = 0;
    }
  }

  html.style.scrollBehavior = prevHtmlBehavior;
  body.style.scrollBehavior = prevBodyBehavior;
};

const scrollToHashTarget = (hash) => {
  const id = (hash || '').replace(/^#/, '');
  if (!id) return false;
  const el = document.getElementById(id);
  if (!el) return false;
  const headerOffset = 140;
  const y = el.getBoundingClientRect().top + window.scrollY - headerOffset;
  window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
  return true;
};

export default function ScrollToTop() {
  const { pathname, search, hash, key } = useLocation();

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const onPopState = () => {
      if (window.location.hash) {
        setTimeout(() => scrollToHashTarget(window.location.hash), 80);
      } else {
        forceScrollTop();
        setTimeout(forceScrollTop, 60);
      }
    };
    const onLinkClick = (e) => {
      const a = e.target?.closest?.('a[href]');
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (href.includes('#')) {
        const targetHash = '#' + href.split('#')[1];
        setTimeout(() => scrollToHashTarget(targetHash), 100);
        return;
      }
      if (href.startsWith('/')) {
        forceScrollTop();
        setTimeout(forceScrollTop, 60);
      }
    };
    window.addEventListener('popstate', onPopState);
    document.addEventListener('click', onLinkClick, true);
    return () => {
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('click', onLinkClick, true);
    };
  }, []);

  useLayoutEffect(() => {
    if (hash) {
      const t1 = setTimeout(() => scrollToHashTarget(hash), 60);
      const t2 = setTimeout(() => scrollToHashTarget(hash), 220);
      const t3 = setTimeout(() => scrollToHashTarget(hash), 450);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    }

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
