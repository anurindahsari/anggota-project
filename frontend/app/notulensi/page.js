'use client';

import { useEffect, useState } from 'react';
import { apiFetch, notulensiFileUrl } from '../../lib/api';
import PublicNav from '../../components/PublicNav';
import PageHero from '../../components/PageHero';
import { useReveal } from '../../lib/useReveal';

const fmt = (d) => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

export default function NotulensiPublikPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    apiFetch('/events/notulensi/public').then((d) => setItems(d.notulensi || [])).catch((err) => setError(err.message));
  }, []);
  useReveal(items ? items.length : 0);

  return (
    <div className="hx">
      <PublicNav />
      <PageHero eyebrow="Arsip" line1="Notulensi" line2="terbuka." lead="Catatan hasil rapat dan kegiatan DPC Surabaya yang dibuka untuk umum." />
      <div className="kt-wrap">
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {!items && !error && (<div className="stack" aria-busy="true">{[0, 1, 2].map((i) => (<div key={i} className="ev-card"><div className="sk sk-date" /><div className="ev-body"><div className="sk sk-line" /><div className="sk sk-line short" /></div></div>))}</div>)}
        {items && items.length === 0 && (<div className="pd-empty"><b>Belum ada notulensi yang dipublikasikan.</b><span>Notulensi yang dibuka untuk umum akan muncul di sini.</span></div>)}
        <div className="stack">
          {items && items.map((n) => (
            <div className="ev-card hx-reveal" key={n.id}>
              <div className="ev-date doc" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></svg>
              </div>
              <div className="ev-body">
                <div className="ev-title">{n.title}</div>
                <div className="ev-meta">{fmt(n.event_date)}{n.location ? ` · ${n.location}` : ''}</div>
              </div>
              <a href={notulensiFileUrl(n.id)} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">Buka</a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
