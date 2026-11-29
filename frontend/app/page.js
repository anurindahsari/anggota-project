'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import PublicNav from '../components/PublicNav';
import { apiFetch, getToken } from '../lib/api';

const CITIES = ['Surabaya', 'Sidoarjo', 'Gresik', 'Mojokerto', 'Lamongan', 'Bojonegoro', 'Tuban', 'Jombang'];
const CATEGORIES = ['SPBU', 'Agen LPG', 'SP(P)BE', 'Transportir', 'Retester', 'Pelumas'];

function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.hx-reveal');
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { threshold: 0.15 });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

function FeatureIcon({ name }) {
  const c = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (name === 'iuran') return (<svg {...c}><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10h18" /><path d="M7 15h3" /></svg>);
  if (name === 'bayar') return (<svg {...c}><path d="M4 8h13l-3-3" /><path d="M20 16H7l3 3" /></svg>);
  return (<svg {...c}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M8 3v4M16 3v4M3.5 10h17" /><path d="M9 15l2 2 4-4" /></svg>);
}

function spot(e) {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', e.clientX - r.left + 'px');
  e.currentTarget.style.setProperty('--my', e.clientY - r.top + 'px');
}

const FAQ = [
  ['Siapa yang bisa masuk?', 'Anggota dengan nomor WhatsApp yang sudah terdaftar di sekretariat DPC. Nomor yang belum terdaftar tidak bisa membuka data.'],
  ['Kapan status berubah jadi Lunas?', 'Setelah pengurus memeriksa bukti transfer yang kamu kirim. Selama diperiksa, statusnya Menunggu verifikasi.'],
  ['Nomor saya belum bisa dipakai masuk.', 'Hubungi sekretariat lewat halaman Kontak supaya nomor WhatsApp kamu didaftarkan atau diperbarui.'],
  ['Satu akun untuk beberapa PT?', 'Bisa. Semua badan usaha yang terhubung ke nomor kamu tampil di satu dashboard.'],
];

function ScrollBar() {
  const ref = useRef(null);
  useEffect(() => {
    const on = () => {
      const h = document.documentElement;
      const p = h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight);
      if (ref.current) ref.current.style.transform = `scaleX(${p})`;
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return <div className="hx-progress" ref={ref} aria-hidden="true" />;
}

export default function HomePage() {
  const [posts, setPosts] = useState([]);
  const [loggedIn, setLoggedIn] = useState(false);
  useReveal();

  useEffect(() => {
    setLoggedIn(!!getToken());
    apiFetch('/gallery')
      .then((data) => setPosts((data.posts || []).filter((p) => p.cover_image_url).slice(0, 4)))
      .catch(() => {});
  }, []);

  return (
    <div className="hx">
      <ScrollBar />
      <PublicNav />

      <section className="hx-hero">
        <div className="hx-mesh" aria-hidden="true"><i /><i /><i /></div>
        <div className="hx-hero-inner">
          <div className="hx-hero-copy">
            <span className="home-eyebrow">Hiswana Migas DPC Surabaya</span>
            <h1 className="hx-h1">
              <span>Cek dan bayar</span>
              <span className="hx-h1-grad">iuran anggota.</span>
            </h1>
            <p className="hx-lead">Masuk dengan nomor WhatsApp terdaftar. Lihat tagihan, kirim bukti transfer, dan ikut acara.</p>
            <div className="home-cta">
              <Link href={loggedIn ? '/dashboard' : '/login'}>
                <button className="btn btn-primary btn-lg">{loggedIn ? 'Buka Dashboard' : 'Masuk'}</button>
              </Link>
              <Link href="/panduan"><button className="btn btn-secondary btn-lg">Panduan</button></Link>
            </div>
            <p className="hx-cities-line">{CITIES.join(' · ')}</p>
          </div>
          <div className="hx-art" aria-hidden="true">
            <div className="hx-art-card c1"><FeatureIcon name="iuran" /><b>Iuran</b></div>
            <div className="hx-art-card c2"><FeatureIcon name="bayar" /><b>Bayar</b></div>
            <div className="hx-art-card c3"><FeatureIcon name="acara" /><b>Acara</b></div>
            <div className="hx-art-ring r1" /><div className="hx-art-ring r2" />
          </div>
        </div>
      </section>

      <section className="hx-section">
        <h2 className="hx-h2 hx-reveal">Tiga hal, <span className="hx-muted">satu tempat.</span></h2>
        <div className="hx-bento">
          <article onMouseMove={spot} className="hx-tile hx-tile-lg hx-reveal">
            <div className="home-feature-icon"><FeatureIcon name="iuran" /></div>
            <h3>Cek status iuran</h3>
            <p>Lihat badan usaha mana yang sudah lunas dan mana yang masih kurang, lengkap dengan nominalnya.</p>
          </article>
          <article onMouseMove={spot} className="hx-tile hx-reveal" style={{ transitionDelay: '80ms' }}>
            <div className="home-feature-icon"><FeatureIcon name="bayar" /></div>
            <h3>Bayar dan kirim bukti</h3>
            <p>Transfer, unggah bukti, pantau sampai diverifikasi.</p>
          </article>
          <article onMouseMove={spot} className="hx-tile hx-reveal" style={{ transitionDelay: '160ms' }}>
            <div className="home-feature-icon"><FeatureIcon name="acara" /></div>
            <h3>Ikut acara</h3>
            <p>Dapat tiket QR begitu iuran lunas.</p>
          </article>
          <article onMouseMove={spot} className="hx-tile hx-tile-wide hx-reveal" style={{ transitionDelay: '240ms' }}>
            <h3>Dicek pengurus, bukan sistem otomatis</h3>
            <p>Setiap bukti transfer diperiksa admin sebelum status berubah jadi Lunas. Hanya nomor WhatsApp terdaftar yang bisa membuka data.</p>
            <ul className="home-chips">{CATEGORIES.map((c) => (<li key={c}>{c}</li>))}</ul>
          </article>
        </div>
      </section>

      <section className="hx-dark">
        <div className="hx-section hx-dark-inner">
          <h2 className="hx-h2 hx-reveal">Dari tagihan sampai tiket, <span className="hx-muted-d">empat langkah.</span></h2>
          <ol className="hx-timeline">
            {[['Masuk', 'Pakai nomor WhatsApp yang terdaftar di DPC.'], ['Cek', 'Lihat iuran tiap badan usaha dan nominal yang kurang.'], ['Bayar', 'Transfer ke rekening organisasi, lalu unggah buktinya.'], ['Lunas', 'Pengurus memverifikasi, tiket acara langsung aktif.']].map(([t, d], n) => (
              <li key={t} className="hx-reveal" style={{ transitionDelay: n * 100 + 'ms' }}>
                <span className="hx-tl-n">{n + 1}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {posts.length > 0 && (
        <section className="hx-section hx-gallery">
          <div className="hx-gallery-head">
            <h2 className="hx-h2 hx-reveal">Kegiatan terbaru</h2>
            <Link href="/galeri" className="hx-link">Lihat semua →</Link>
          </div>
          <div className="hx-photos">
            {posts.map((p, n) => (
              <Link href="/galeri" key={p.id || n} className={'hx-photo hx-reveal' + (n === 0 ? ' big' : '')} style={{ transitionDelay: n * 70 + 'ms' }}>
                <img src={p.cover_image_url} alt={p.title} loading="lazy" />
                <span>{p.title}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="hx-section">
        <h2 className="hx-h2 hx-reveal">Pertanyaan yang sering muncul</h2>
        <div className="hx-faq">
          {FAQ.map(([q, a]) => (
            <details key={q} className="hx-reveal">
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      {!loggedIn && (
        <section className="home-band">
          <div className="home-band-inner">
            <div>
              <h2>Sudah terdaftar sebagai anggota?</h2>
              <p>Masuk memakai nomor WhatsApp yang terdaftar di DPC. Kalau belum bisa masuk, hubungi sekretariat.</p>
            </div>
            <div className="home-band-actions">
              <Link href="/login"><button className="btn btn-white btn-lg">Masuk</button></Link>
              <Link href="/kontak" className="home-band-link">Hubungi sekretariat</Link>
            </div>
          </div>
        </section>
      )}

      <footer className="home-footer">
        <div className="home-footer-inner">
          <div className="home-footer-brand">Hiswana Migas DPC Surabaya</div>
          <nav className="home-footer-links" aria-label="Tautan bawah">
            <Link href="/galeri">Galeri</Link>
            <Link href="/panduan">Panduan</Link>
            <Link href="/kontak">Kontak</Link>
            <a href="https://padelday.hiswanamigassby.com/">Padel Day</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
