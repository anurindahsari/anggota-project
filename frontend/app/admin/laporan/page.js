'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { apiFetch, downloadReport, getToken } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

const ACTION = {
  report_set_lunas: 'Status diubah jadi Lunas (koreksi manual)',
  report_set_belum_lunas: 'Status diubah jadi Belum lunas (koreksi manual)',
  payment_verified: 'Bukti transfer disetujui',
  payment_rejected: 'Bukti transfer ditolak',
  owner_updated: 'Data pemilik diubah',
  unit_updated: 'Data unit usaha diubah',
  phone_changed: 'Nomor WhatsApp diganti oleh pemilik',
  rate_changed: 'Tarif iuran per bulan diubah',
};
const FIELD = { full_name: 'Nama', phone: 'Nomor HP', status: 'Status', business_name: 'Nama usaha', business_type: 'Bidang usaha', unit_number: 'Nomor unit', address: 'Alamat', city: 'Kota', contact_email: 'Email' };

const wib = (d) => new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) + ' WIB';

function detailOf(h) {
  const o = h.old_value || {}, n = h.new_value || {};
  if (h.action.startsWith('report_set_')) return `${o.status || '-'} → ${n.status}${n.period ? ` · ${n.period}` : ''}`;
  if (h.action === 'rate_changed') return `Perubahan 1: ${o.c1} → ${n.c1}. Perubahan 2: ${o.c2} → ${n.c2}.`;
  if (h.action === 'payment_verified') return 'Status menjadi Lunas';
  if (h.action === 'payment_rejected') return null; // alasan tampil sebagai catatan
  const keys = Object.keys(n);
  if (keys.length === 0) return null;
  return keys.map((k) => `${FIELD[k] || k}: ${o[k] ?? '(kosong)'} → ${n[k]}`).join('; ');
}

export default function LaporanPage() {
  const ready = useAuthGuard();
  const [periods, setPeriods] = useState([]);
  const [periodId, setPeriodId] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [history, setHistory] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [q, setQ] = useState('');
  const [histLoading, setHistLoading] = useState(true);
  const fileRef = useRef(null);

  async function loadHistory({ reset = true, query = q } = {}) {
    setHistLoading(true);
    try {
      const offset = reset ? 0 : history.length;
      const d = await apiFetch(`/admin/history?limit=30&offset=${offset}&q=${encodeURIComponent(query)}`);
      setHistory((prev) => (reset ? d.items : [...prev, ...d.items]));
      setHasMore(d.hasMore);
    } catch (e) {
      setError(e.message);
    } finally {
      setHistLoading(false);
    }
  }

  useEffect(() => {
    if (!ready) return;
    apiFetch('/admin/periods').then((d) => {
      setPeriods(d.periods);
      const cur = d.periods.find((p) => p.is_current) || d.periods[0];
      if (cur) setPeriodId(cur.id);
    }).catch(() => {});
    loadHistory().then(() => {
      if (window.location.hash === '#riwayat') setTimeout(() => document.getElementById('riwayat')?.scrollIntoView({ behavior: 'smooth' }), 100);
    });
  }, [ready]);

  async function handleDownload() {
    setError(''); setDone(''); setDownloading(true);
    try { await downloadReport(periodId); } catch (e) { setError(e.message); } finally { setDownloading(false); }
  }

  async function send(path) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${API_URL}${path}`, { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` }, body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Gagal memproses file. Coba lagi.');
    return data;
  }

  async function handlePreview() {
    setError(''); setDone(''); setPreview(null);
    if (!file) return setError('Pilih file Excel dulu.');
    setBusy('preview');
    try { setPreview(await send('/admin/report/preview')); } catch (e) { setError(e.message); } finally { setBusy(''); }
  }

  async function handleApply() {
    setError(''); setBusy('apply');
    try {
      const d = await send('/admin/report/apply');
      setDone(d.message);
      setPreview(null); setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      loadHistory();
    } catch (e) { setError(e.message); } finally { setBusy(''); }
  }

  function resetUpload() {
    setPreview(null); setFile(null); setError('');
    if (fileRef.current) fileRef.current.value = '';
  }

  if (!ready) return null;
  const rows = preview ? preview.changes : [];

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="text-secondary" style={{ fontSize: 13.5, fontWeight: 500 }}>← Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page-wide">
        <h1 className="page-title">Laporan iuran</h1>
        <p className="page-subtitle">Unduh laporan dalam bentuk Excel. Kalau ada yang perlu dikoreksi, ubah di Excel lalu unggah kembali. Semua perubahan tercatat di riwayat.</p>

        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {done && <div className="alert alert-success" role="status">{done} Lihat catatannya di Riwayat perubahan di bawah.</div>}

        <div className="card lp-step">
          <div className="lp-num">1</div>
          <div className="lp-body">
            <h2>Unduh laporan</h2>
            <p>Satu baris per unit usaha: iuran per bulan, yang seharusnya sudah dibayar sampai bulan ini, yang sudah dibayar, dan kurang bayarnya. Kolom kuning dan lembar &ldquo;Tarif Iuran&rdquo; dipakai untuk koreksi.</p>
            <div className="lp-actions">
              {periods.length > 1 && (
                <select className="input lp-select" value={periodId} onChange={(e) => setPeriodId(e.target.value)} aria-label="Periode iuran">
                  {periods.map((p) => <option key={p.id} value={p.id}>{p.name}{p.is_current ? ' (berjalan)' : ''}</option>)}
                </select>
              )}
              <button type="button" className="btn btn-primary" disabled={downloading || !periodId} onClick={handleDownload}>
                {downloading ? 'Menyiapkan file...' : 'Unduh laporan Excel'}
              </button>
            </div>
          </div>
        </div>

        <div className="card lp-step">
          <div className="lp-num">2</div>
          <div className="lp-body">
            <h2>Sudah dikoreksi? Unggah kembali</h2>
            <p>Di Excel: ganti kolom <b>Status</b> pada baris yang perlu dikoreksi lalu isi <b>Catatan koreksi</b>, dan/atau isi <b>Perubahan 1 dan 2</b> di lembar Tarif Iuran. Simpan, lalu pilih filenya di sini. Belum ada yang berubah sebelum kamu menekan Terapkan.</p>
            <div className="lp-actions">
              <input ref={fileRef} className="input" type="file" accept=".xlsx" aria-label="File Excel hasil koreksi"
                onChange={(e) => { setFile(e.target.files[0] || null); setPreview(null); setError(''); setDone(''); }} />
              <button type="button" className="btn btn-secondary" disabled={!file || busy !== ''} onClick={handlePreview}>
                {busy === 'preview' ? 'Memeriksa...' : 'Periksa perubahan'}
              </button>
            </div>

            {preview && (
              <div className="lp-preview">
                <div className="lp-chips">
                  <span className="badge badge-success">{preview.counts.ok} akan diubah</span>
                  {preview.counts.error > 0 && <span className="badge badge-danger">{preview.counts.error} perlu diperbaiki</span>}
                  {preview.counts.skip > 0 && <span className="badge">{preview.counts.skip} dilewati</span>}
                </div>
                {preview.rate && (
                  <div className={`lp-change ${preview.rate.state === 'ok' ? 'lp-ok' : 'lp-error'}`} style={{ marginTop: 12 }}>
                    <div className="lp-change-top"><b>Tarif iuran per bulan</b></div>
                    {preview.rate.state === 'ok' ? (
                      <div style={{ marginTop: 4 }}>
                        <div>Perubahan 1: {preview.rate.to.c1}</div>
                        <div>Perubahan 2: {preview.rate.to.c2}</div>
                        <div style={{ marginTop: 6 }}>
                          Dampaknya: <b>{preview.rate.impact.toKurang}</b> unit yang tadinya Lunas menjadi Belum lunas, dan <b>{preview.rate.impact.toLunas}</b> unit menjadi Lunas.
                        </div>
                      </div>
                    ) : <div style={{ marginTop: 4 }}>{preview.rate.message} Perubahan tarif tidak ikut diterapkan.</div>}
                  </div>
                )}
                {rows.length === 0 && !preview.rate && <p className="text-secondary" style={{ marginTop: 12 }}>Tidak ada status atau tarif yang diubah, jadi tidak ada yang berubah.</p>}
                <div className="lp-changes">
                  {rows.map((c) => (
                    <div key={c.unitId} className={`lp-change lp-${c.state}`}>
                      <div className="lp-change-top">
                        <b>{c.business || '(unit tidak dikenal)'}</b>
                        <span className="text-secondary">baris {c.row}</span>
                      </div>
                      {c.owner && <div className="text-secondary" style={{ fontSize: 13 }}>{c.owner}{c.unitNumber ? ` · ${c.unitNumber}` : ''}</div>}
                      {c.state === 'ok' && <div style={{ marginTop: 4 }}>{c.from} → <b>{c.to}</b>. Catatan: {c.note}</div>}
                      {c.state !== 'ok' && <div style={{ marginTop: 4 }}>{c.message}</div>}
                    </div>
                  ))}
                </div>
                {(preview.counts.error > 0 || preview.rate?.state === 'error') && (preview.counts.ok > 0 || preview.rate?.state === 'ok') && (
                  <p className="text-secondary" style={{ fontSize: 13, marginTop: 10 }}>Bagian yang perlu diperbaiki tidak ikut diterapkan. Kamu bisa memperbaikinya di Excel lalu mengunggah lagi.</p>
                )}
                <div className="lp-actions" style={{ marginTop: 14 }}>
                  <button type="button" className="btn btn-primary" disabled={(preview.counts.ok === 0 && preview.rate?.state !== 'ok') || busy !== ''} onClick={handleApply}>
                    {busy === 'apply' ? 'Menerapkan...' : `Terapkan ${preview.counts.ok + (preview.rate?.state === 'ok' ? 1 : 0)} perubahan`}
                  </button>
                  <button type="button" className="btn btn-secondary" disabled={busy !== ''} onClick={resetUpload}>Batal</button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="card lp-step" id="riwayat" style={{ display: 'block' }}>
          <h2 style={{ fontSize: 17, marginBottom: 4 }}>Riwayat perubahan</h2>
          <p className="text-secondary" style={{ fontSize: 13.5, marginBottom: 12 }}>Siapa mengubah apa dan kapan. Data tidak dihapus, hanya ditambah catatan baru.</p>
          <form onSubmit={(e) => { e.preventDefault(); loadHistory({ reset: true, query: q }); }} className="lp-actions" style={{ marginBottom: 6 }}>
            <input className="input" placeholder="Cari nama usaha, pemilik, atau catatan" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari riwayat" />
            <button type="submit" className="btn btn-secondary">Cari</button>
          </form>
          {histLoading && history.length === 0 && <div className="text-muted" style={{ padding: '12px 0' }}>Memuat...</div>}
          {!histLoading && history.length === 0 && <div className="text-muted" style={{ padding: '12px 0' }}>Belum ada riwayat perubahan.</div>}
          <div className="lp-history">
            {history.map((h) => {
              const detail = detailOf(h);
              return (
                <div className="lp-hitem" key={h.id}>
                  <div className="lp-hitem-top">
                    <b>{ACTION[h.action] || h.action}</b>
                    <span className="text-secondary">{wib(h.created_at)}</span>
                  </div>
                  {(h.business_name || h.owner_name) && (
                    <div style={{ fontSize: 13.5 }}>{h.business_name || h.owner_name}{h.business_name && h.owner_name ? ` · ${h.owner_name}` : ''}{h.unit_number ? ` · ${h.unit_number}` : ''}</div>
                  )}
                  {detail && <div className="text-secondary" style={{ fontSize: 13 }}>{detail}</div>}
                  {h.note && <div style={{ fontSize: 13 }}>Catatan: {h.note}</div>}
                  <div className="text-muted" style={{ fontSize: 12.5 }}>Oleh {h.actor_name || 'pemilik unit'}</div>
                </div>
              );
            })}
          </div>
          {hasMore && (
            <button type="button" className="btn btn-secondary" style={{ marginTop: 12 }} disabled={histLoading} onClick={() => loadHistory({ reset: false })}>
              {histLoading ? 'Memuat...' : 'Tampilkan lebih banyak'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
