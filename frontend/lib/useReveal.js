'use client';
import { useEffect } from 'react';

// Memunculkan elemen .hx-reveal pelan-pelan saat masuk layar. Mati otomatis kalau pengguna
// memilih "kurangi gerakan" (lihat CSS prefers-reduced-motion).
export function useReveal(dep) {
  useEffect(() => {
    const els = document.querySelectorAll('.hx-reveal:not(.in)');
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.1 });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [dep]);
}
