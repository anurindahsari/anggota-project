'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import PublicNav from '../components/PublicNav';
import { apiFetch, getToken } from '../lib/api';

// Jumlah badan usaha anggota (per 30 Nov 2026, dari database). Perbarui angka ini jika berubah.
const MEMBER_UNITS = 833;

const CITIES = ['Surabaya', 'Sidoarjo', 'Gresik', 'Mojokerto', 'Lamongan', 'Bojonegoro', 'Tuban', 'Jombang'];
const CATEGORIES = ['SPBU', 'Agen LPG', 'SP(P)BE', 'Transportir', 'Retester', 'Pelumas'];

function Icon({ name }) {
  const c = { width: 26, height: 26, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (name === 'acara') return (<svg {...c}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M8 3v4M16 3v4M3.5 10h17" /><path d="M9 15l2 2 4-4" /></svg>);
  if (name === 'galeri') return (<svg {...c}><rect x="3" y="4" width="18" height="16" rx="2.5" /><circle cx="9" cy="10" r="1.7" /><path d="M21 16l-5-5-8 8" /></svg>);
  return (<svg {...c}><circle cx="9" cy="8.5" r="3.2" /><path d="M3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" /><circle cx="17.5" cy="9.5" r="2.5" /><path d="M16.5 14.6c2.6.2 4.5 2 4.5 4.9" /></svg>);
}

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.hx-reveal');
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.12 });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  });
}

function CountUp({ to }) {
  const ref = useRef(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(to); return; }
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / 1000);
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref}>{n}</span>;
}

function fmtDate(d) {
  try { return new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; }
}

export default function HomePage() {
  const [posts, setPosts] = useState([]);
  const [events, setEvents] = useState(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [notulensi, setNotulensi] = useState([]);
  useReveal();

  useEffect(() => {
    const logged = !!getToken();
    setLoggedIn(logged);
    apiFetch('/gallery')
      .then((data) => setPosts((data.posts || []).filter((p) => p.cover_image_url).slice(0, 5)))
      .catch(() => {});
    apiFetch('/events/notulensi/public').then((d) => setNotulensi((d.notulensi || []).slice(0, 3))).catch(() => {});
    if (logged) {
      apiFetch('/events/upcoming').then((d) => setEvents((d.events || []).slice(0, 3))).catch(() => setEvents([]));
    }
  }, []);

  return (
    <div className="hx">
      <PublicNav />

      <section className="hx-hero">
        <div className="hx-mesh" aria-hidden="true"><i /><i /><i /></div>
        <div className="hx-hero-inner">
          <div className="hx-hero-copy">
            <span className="home-eyebrow">Himpunan Wiraswasta Nasional Minyak dan Gas Bumi</span>
            <h1 className="hx-h1">
              <span>Hiswana Migas</span>
              <span className="hx-h1-grad">DPC Surabaya.</span>
            </h1>
            <p className="hx-lead">Organisasi pengusaha SPBU, agen LPG, SP(P)BE, transportir, retester, dan pelumas di wilayah DPC Surabaya.</p>
            <div className="home-cta">
              <Link href="/galeri"><button className="btn btn-primary btn-lg">Lihat kegiatan</button></Link>
              <Link href={loggedIn ? '/dashboard' : '/login'}><button className="btn btn-secondary btn-lg">{loggedIn ? 'Dashboard' : 'Masuk anggota'}</button></Link>
            </div>
          </div>
          <div className="hx-quick">
            <Link href={loggedIn ? '/events' : '/login'} className="hx-quick-card q1"><Icon name="acara" /><b>Acara</b><span>Agenda dan konfirmasi hadir</span></Link>
            <Link href="/galeri" className="hx-quick-card q2"><Icon name="galeri" /><b>Galeri</b><span>Dokumentasi kegiatan</span></Link>
            <Link href="/kontak" className="hx-quick-card q3"><Icon name="anggota" /><b>Sekretariat</b><span>Kontak dan alamat</span></Link>
          </div>
        </div>
      </section>

      <section className="hx-stats hx-reveal" aria-label="Angka singkat">
        <div><b><CountUp to={MEMBER_UNITS} /></b><span>badan usaha anggota</span></div>
        <div><b><CountUp to={CITIES.length} /></b><span>kota dan kabupaten</span></div>
        <div><b><CountUp to={CATEGORIES.length} /></b><span>kategori usaha</span></div>
      </section>

      <section className="hx-section">
        <h2 className="hx-h2 hx-reveal">Anggota dari <span className="hx-muted">enam kategori usaha.</span></h2>
        <ul className="hx-cats">
          {CATEGORIES.map((c, n) => (
            <li key={c} className="hx-reveal" style={{ transitionDelay: n * 50 + 'ms' }}>{c}</li>
          ))}
        </ul>
        <p className="hx-cities-line hx-reveal">{CITIES.join(' · ')}</p>
      </section>

      {posts.length > 0 && (
        <section className="hx-section hx-gallery">
          <div className="hx-gallery-head">
            <h2 className="hx-h2 hx-reveal">Kegiatan terbaru</h2>
            <Link href="/galeri" className="hx-link">Lihat semua →</Link>
          </div>
          <div className="hx-photos">
            {posts.map((p, n) => (
              <Link href={`/galeri/${p.id}`} key={p.id || n} className={'hx-photo hx-reveal' + (n === 0 ? ' big' : '')} style={{ transitionDelay: n * 70 + 'ms' }}>
                <img src={p.cover_image_url} alt={p.title} loading="lazy" />
                <span>{p.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="hx-section">
        <h2 className="hx-h2 hx-reveal">Acara</h2>
        {loggedIn && events && events.length > 0 ? (
          <div className="hx-events">
            {events.map((e) => (
              <Link href={`/events/${e.id}`} key={e.id} className="hx-event hx-reveal">
                <b>{e.title}</b>
                <span>{fmtDate(e.event_date)}{e.location ? ` · ${e.location}` : ''}</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="hx-event-note hx-reveal">
            <p>{loggedIn ? 'Belum ada acara terjadwal.' : 'Agenda dan konfirmasi kehadiran acara tersedia untuk anggota terdaftar.'}</p>
            {!loggedIn && <Link href="/login"><button className="btn btn-primary">Masuk anggota</button></Link>}
          </div>
        )}
      </section>

      {notulensi.length > 0 && (
        <section className="hx-section">
          <h2 className="hx-h2 hx-reveal">Notulensi terbaru</h2>
          <div className="hx-events">
            {notulensi.map((n) => (
              <Link href="/notulensi" key={n.id} className="hx-event hx-reveal">
                <b>{n.title}</b>
                <span>{fmtDate(n.event_date)}</span>
              </Link>
            ))}
          </div>
          <p style={{ marginTop: 12 }}><Link href="/notulensi" className="text-secondary" style={{ fontWeight: 500 }}>Lihat semua notulensi →</Link></p>
        </section>
      )}

      <section className="home-band">
        <div className="home-band-inner">
          <div>
            <h2>Ada pertanyaan?</h2>
            <p>Hubungi sekretariat Hiswana Migas DPC Surabaya.</p>
          </div>
          <div className="home-band-actions">
            <Link href="/kontak"><button className="btn btn-white btn-lg">Hubungi sekretariat</button></Link>
          </div>
        </div>
      </section>

      <footer className="home-footer">
        <div className="home-footer-inner">
          <div className="home-footer-brand">Hiswana Migas DPC Surabaya</div>
          <nav className="home-footer-links" aria-label="Tautan bawah">
            <Link href="/galeri">Galeri</Link>
            <Link href="/panduan">Panduan</Link>
            <Link href="/kontak">Kontak</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
