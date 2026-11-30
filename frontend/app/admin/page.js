'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '../../lib/api';
import { useAuthGuard } from '../../lib/useAuthGuard';
import PublicNav from '../../components/PublicNav';
import { useBadge } from '../../lib/useBadge';
import PayStats from '../../components/PayStats';

const ISSUE_LABEL = {
  missing_phone: 'Nomor HP belum ada',
  name_from_business_fallback: 'Nama pemilik belum diisi (sementara memakai nama usaha)',
  missing_unit_number: 'Nomor unit belum ada',
  missing_address: 'Alamat belum ada',
};
const issueText = (list) => list.map((i) => ISSUE_LABEL[i] || i).join(', ');

const ICONS = {
  cek: 'M9 12l2 2 4-4M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  unduh: 'M12 4v12m0 0l-4-4m4 4l4-4M5 20h14',
  anggota: 'M17 20h5v-2a4 4 0 00-5-3.9M9 11a4 4 0 100-8 4 4 0 000 8zM2 20v-2a4 4 0 014-4h6a4 4 0 014 4v2',
  acara: 'M8 7V3m8 4V3M4 11h16M5 5h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z',
  notulensi: 'M9 12h6m-6 4h6M7 3h7l5 5v13H7V3z',
  riwayat: 'M12 8v4l3 2M3 12a9 9 0 109-9 9 9 0 00-6.4 2.6L3 8M3 3v5h5',
  foto: 'M4 7h3l2-3h6l2 3h3v13H4V7zm8 10a4 4 0 100-8 4 4 0 000 8z',
  qr: 'M4 4h6v6H4V4zm10 0h6v6h-6V4zM4 14h6v6H4v-6zm10 0h2v2h-2v-2zm4 0h2v6h-6v-2h4v-4z',
  wa: 'M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z',
};

function Tile({ href, onClick, icon, title, desc, busy }) {
  const body = (
    <>
      <span className="ad-tile-icon" aria-hidden="true">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[icon]} /></svg>
      </span>
      <span className="ad-tile-text">
        <b>{busy ? 'Menyiapkan...' : title}</b>
        <span>{desc}</span>
      </span>
      <span className="ad-tile-go" aria-hidden="true">›</span>
    </>
  );
  return href
    ? <Link href={href} className="ad-tile">{body}</Link>
    : <button type="button" onClick={onClick} disabled={busy} className="ad-tile">{body}</button>;
}

export default function AdminDashboardPage() {
  const ready = useAuthGuard();
  const [summary, setSummary] = useState(null);
  const [flagged, setFlagged] = useState(null);
  const [error, setError] = useState('');
  const [breakdown, setBreakdown] = useState(null);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [expandedTypes, setExpandedTypes] = useState({});
  const badge = useBadge();
  const [showFlagged, setShowFlagged] = useState(false);

  useEffect(() => {
    if (!ready) return;
    Promise.all([apiFetch('/admin/summary'), apiFetch('/admin/flagged')])
      .then(([s, f]) => { setSummary(s); setFlagged(f); })
      .catch((err) => setError(err.message));
  }, [ready]);

  async function handleShowBreakdown() {
    setShowBreakdown((v) => !v);
    if (!breakdown) {
      const data = await apiFetch('/admin/business-units/breakdown');
      setBreakdown(data.breakdown);
    }
  }

  if (!ready) return null;
  if (error) return <div className="page-wide pgx"><div className="alert alert-danger">{error}</div></div>;
  if (!summary) return <div className="page-wide text-muted">Memuat...</div>;

  const { totals, currentPeriod } = summary;
  const total = currentPeriod ? Number(currentPeriod.total_units) : 0;
  const lunas = currentPeriod ? Number(currentPeriod.units_lunas) : 0;
  const lunasPct = total ? Math.round((lunas / total) * 100) : 0;
  const pending = badge.pendingPayments || 0;
  const incomplete = flagged ? flagged.owners.length + flagged.businessUnits.length : 0;

  return (
    <div>
      <PublicNav />
      <div className="page-wide pgx">
        <h1 className="page-title">Dashboard admin</h1>
        <p className="page-subtitle">Mulai dari bagian &ldquo;Perlu dikerjakan&rdquo;. Pekerjaan lainnya ada di bawah, dikelompokkan sesuai tujuannya.</p>

        <h2 className="ad-h2">Perlu dikerjakan</h2>
        <div className="ad-todo">
          {pending > 0 ? (
            <Link href="/admin/pembayaran" className="ad-todo-card ad-warn">
              <span className="ad-todo-num">{pending}</span>
              <span className="ad-todo-text"><b>bukti transfer menunggu dicek</b><span>Anggota sudah membayar dan menunggu konfirmasi kamu.</span></span>
              <span className="ad-todo-btn">Cek sekarang</span>
            </Link>
          ) : (
            <div className="ad-todo-card ad-ok">
              <span className="ad-todo-num" aria-hidden="true">✓</span>
              <span className="ad-todo-text"><b>Tidak ada bukti transfer yang menunggu</b><span>Semua pembayaran yang masuk sudah dicek.</span></span>
            </div>
          )}
          {incomplete > 0 && (
            <button type="button" className="ad-todo-card ad-info" onClick={() => setShowFlagged((v) => !v)} aria-expanded={showFlagged}>
              <span className="ad-todo-num">{incomplete}</span>
              <span className="ad-todo-text"><b>data anggota belum lengkap</b><span>Misalnya nomor HP atau alamat belum terisi.</span></span>
              <span className="ad-todo-btn">{showFlagged ? 'Tutup daftar' : 'Lihat daftar'}</span>
            </button>
          )}
        </div>

        {showFlagged && flagged && (
          <div className="card" style={{ marginTop: 12 }}>
            <div className="list">
              {flagged.owners.slice(0, 8).map((o) => (
                <div className="list-item" key={o.id}>
                  <div className="list-item-title">{o.full_name}</div>
                  <span className="text-muted" style={{ fontSize: 12.5 }}>{issueText(o.data_issues)}</span>
                </div>
              ))}
              {flagged.businessUnits.slice(0, 8).map((u) => (
                <div className="list-item" key={u.id}>
                  <div className="list-item-title">{u.business_name}</div>
                  <span className="text-muted" style={{ fontSize: 12.5 }}>{issueText(u.data_issues)}</span>
                </div>
              ))}
            </div>
            <p className="text-muted" style={{ fontSize: 12.5, margin: '10px 0 12px' }}>
              Menampilkan sebagian dari {incomplete} data. Untuk melengkapinya, buka &ldquo;Cari dan ubah data anggota&rdquo; di bawah.
            </p>
            <Link href="/admin/anggota" className="btn btn-primary btn-sm">Buka data anggota</Link>
          </div>
        )}

        <h2 className="ad-h2">Siapa yang sudah bayar iuran</h2>
        <PayStats />

        {currentPeriod && (
          <>
            <h2 className="ad-h2">Ringkasan {currentPeriod.name}</h2>
            <div className="card">
              <div className="ad-progress-head">
                <span><b>{lunas}</b> dari {total} unit usaha sudah lunas</span>
                <b>{lunasPct}%</b>
              </div>
              <div className="ad-bar" role="progressbar" aria-valuenow={lunasPct} aria-valuemin={0} aria-valuemax={100}>
                <div style={{ width: `${lunasPct}%` }} />
              </div>
              <p className="text-secondary" style={{ fontSize: 13, marginTop: 10 }}>
                Belum lunas: {total - lunas} unit. Terdaftar {totals.total_owners} pemilik dengan {totals.total_units} unit usaha.{' '}
                <button type="button" className="ad-linkbtn" onClick={handleShowBreakdown}>
                  {showBreakdown ? 'Tutup rincian' : 'Lihat rincian per jenis usaha'}
                </button>
              </p>
              {showBreakdown && (
                <div style={{ marginTop: 12 }}>
                  {!breakdown && <div className="text-muted" style={{ fontSize: 13 }}>Memuat rincian...</div>}
                  {breakdown && (() => {
                    const grouped = {};
                    breakdown.forEach((b) => { (grouped[b.business_type] = grouped[b.business_type] || []).push(b); });
                    return Object.entries(grouped).map(([type, rows]) => {
                      const sum = rows.reduce((a, r) => a + Number(r.total), 0);
                      const isOpen = !!expandedTypes[type];
                      return (
                        <div key={type} style={{ borderTop: '1px solid var(--border)', padding: '10px 0' }}>
                          <button type="button" className="ad-row" onClick={() => setExpandedTypes((prev) => ({ ...prev, [type]: !prev[type] }))} aria-expanded={isOpen}>
                            <span style={{ fontWeight: 600, fontSize: 13.5 }}>{type}</span>
                            <span className="text-secondary" style={{ fontSize: 13 }}>{sum} unit {isOpen ? '▲' : '▼'}</span>
                          </button>
                          {isOpen && rows.map((r, i) => (
                            <div key={i} className="row-between" style={{ fontSize: 13, padding: '3px 0' }}>
                              <span className="text-secondary">{r.city}</span><span>{r.total}</span>
                            </div>
                          ))}
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          </>
        )}

        <h2 className="ad-h2">Pekerjaan yang sering dilakukan</h2>

        <h3 className="ad-h3">Iuran dan pembayaran</h3>
        <div className="ad-tiles">
          <Tile href="/admin/pembayaran" icon="cek" title="Cek bukti transfer" desc={pending > 0 ? `${pending} menunggu. Cocokkan dengan mutasi rekening lalu setujui atau tolak.` : 'Cocokkan bukti transfer dengan mutasi rekening, lalu setujui atau tolak.'} />
          <Tile href="/admin/laporan" icon="unduh" title="Laporan iuran (Excel)" desc="Unduh laporan rapi, koreksi manual di Excel, lalu unggah kembali. Ada riwayat perubahan." />
        </div>

        <h3 className="ad-h3">Data anggota</h3>
        <div className="ad-tiles">
          <Tile href="/admin/anggota" icon="anggota" title="Cari dan ubah data anggota" desc="Cari nama pemilik atau unit usaha, lalu perbaiki nomor HP, alamat, dan data lainnya." />
          <Tile href="/admin/data-uji" icon="cek" title="Bersihkan data uji coba" desc="Tinjau dan hapus data dummy, bukti transfer uji, dan acara atau foto percobaan." />
          <Tile href="/admin/laporan#riwayat" icon="riwayat" title="Riwayat perubahan" desc="Lihat siapa mengubah apa dan kapan: pembayaran, koreksi, dan data anggota." />
        </div>

        <h3 className="ad-h3">Acara</h3>
        <div className="ad-tiles">
          <Tile href="/admin/acara/tambah" icon="acara" title="Buat acara baru" desc="Isi nama, tanggal, dan tempat. Anggota langsung bisa konfirmasi hadir." />
          <Tile href="/checkin" icon="qr" title="Check-in peserta" desc="Pindai QR kehadiran anggota saat acara berlangsung." />
          <Tile href="/admin/acara" icon="notulensi" title="Unggah notulensi" desc="Pilih acara, unggah filenya, lalu atur dibuka untuk umum atau khusus anggota." />
        </div>

        <h3 className="ad-h3">Informasi untuk anggota</h3>
        <div className="ad-tiles">
          <Tile href="/galeri/tambah" icon="foto" title="Tambah foto kegiatan" desc="Unggah foto dan cerita singkat dokumentasi kegiatan ke Galeri." />
          <Tile href="/admin/blast" icon="wa" title="Kirim pesan WhatsApp ke anggota" desc="Kirim pengumuman ke semua anggota atau hanya yang kamu pilih." />
        </div>
      </div>
    </div>
  );
}
