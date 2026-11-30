'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { apiFetch, getRole } from '../../lib/api';
import PublicNav from '../../components/PublicNav';
import PageHero from '../../components/PageHero';
import { useReveal } from '../../lib/useReveal';

function fmt(d) {
  try { return new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; }
}
const yearOf = (d) => { try { return String(new Date(d).getFullYear()); } catch { return ''; } };

export default function GaleriPage() {
  const [posts, setPosts] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [year, setYear] = useState('Semua');

  useEffect(() => {
    const admin = getRole() === 'admin';
    setIsAdmin(admin);
    const load = admin ? apiFetch('/gallery/admin/all').catch(() => apiFetch('/gallery')) : apiFetch('/gallery');
    load.then((data) => setPosts(data.posts)).catch(() => setPosts([]));
  }, []);

  const years = useMemo(() => {
    const set = new Set((posts || []).map((p) => yearOf(p.event_date)).filter(Boolean));
    return ['Semua', ...[...set].sort((a, b) => b - a)];
  }, [posts]);
  const shown = useMemo(() => (posts || []).filter((p) => year === 'Semua' || yearOf(p.event_date) === year), [posts, year]);
  useReveal(shown.length);

  async function toggle(p) {
    setBusyId(p.id);
    try {
      await apiFetch(`/gallery/${p.id}/visibility`, { method: 'PATCH', body: JSON.stringify({ isPublic: !p.is_public }) });
      setPosts((list) => list.map((x) => (x.id === p.id ? { ...x, is_public: !p.is_public } : x)));
    } catch (e) {
      alert(e.message || 'Gagal mengubah.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="hx">
      <PublicNav />
      <PageHero eyebrow="Dokumentasi" line1="Galeri" line2="kegiatan." lead="Momen rapat, pertemuan, dan kegiatan Hiswana Migas DPC Surabaya.">
        {isAdmin && <Link href="/galeri/tambah" className="btn btn-primary">Tambah dokumentasi</Link>}
      </PageHero>

      <div className="kt-wrap">
        {years.length > 2 && (
          <div className="chips" role="group" aria-label="Filter tahun" style={{ marginBottom: 18 }}>
            {years.map((y) => (<button key={y} type="button" className={'chip' + (year === y ? ' on' : '')} aria-pressed={year === y} onClick={() => setYear(y)}>{y}</button>))}
          </div>
        )}

        {!posts && (
          <div className="gl-grid" aria-busy="true" aria-label="Memuat galeri">
            {[0, 1, 2, 3, 4, 5].map((i) => (<div key={i} className="gl-card"><div className="sk sk-img" /><div className="gl-body"><div className="sk sk-line" /><div className="sk sk-line short" /></div></div>))}
          </div>
        )}
        {posts && shown.length === 0 && (
          <div className="pd-empty"><b>Belum ada dokumentasi{year !== 'Semua' ? ` untuk ${year}` : ''}.</b><span>Dokumentasi kegiatan akan muncul di sini.</span></div>
        )}

        <div className="gl-grid">
          {shown.map((p, n) => (
            <div className="gl-card hx-reveal" key={p.id} style={{ transitionDelay: (n % 6) * 40 + 'ms' }}>
              <Link href={`/galeri/${p.id}`} className="gl-link">
                {p.cover_image_url ? <img src={p.cover_image_url} alt={p.title} loading="lazy" /> : <div className="gl-empty" />}
                <div className="gl-body">
                  <div className="gl-title">{p.title}</div>
                  {p.event_date && <div className="gl-date">{fmt(p.event_date)}</div>}
                </div>
              </Link>
              {isAdmin && (
                <div className="gl-admin">
                  <span className={'badge ' + (p.is_public ? 'badge-success' : 'badge-pending')}>{p.is_public ? 'Publik' : 'Privat'}</span>
                  <button className="btn btn-secondary btn-sm" disabled={busyId === p.id} onClick={() => toggle(p)}>{p.is_public ? 'Jadikan privat' : 'Jadikan publik'}</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
