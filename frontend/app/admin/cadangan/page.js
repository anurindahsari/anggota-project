'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiFetch, downloadFile } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';

const dateText = (d) => (d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '');

export default function CadanganPage() {
  const ready = useAuthGuard();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [chk, setChk] = useState(null);
  const [checking, setChecking] = useState(false);

  async function backup() {
    setBusy(true); setErr(''); setMsg('');
    try { await downloadFile('/admin/backup.xlsx', 'cadangan-portal.xlsx'); setMsg('Cadangan sudah diunduh. Simpan di tempat aman, misalnya Google Drive.'); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  async function check() {
    setChecking(true); setErr('');
    try { setChk(await apiFetch('/admin/storage-check')); } catch (e) { setErr(e.message); } finally { setChecking(false); }
  }

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page pgx">
        <h1 className="page-title">Cadangan dan penyimpanan</h1>
        <p className="page-subtitle">Simpan salinan data secara berkala, dan pastikan bukti transfer serta foto masih tersimpan di server.</p>

        {err && <div className="alert alert-danger" role="alert">{err}</div>}
        {msg && <div className="alert alert-success" role="status">{msg}</div>}

        <div className="card">
          <h2 className="pf-h">1. Cadangan data (Excel)</h2>
          <p className="text-secondary" style={{ fontSize: 14, marginTop: 0 }}>Berisi pemilik, unit usaha, periode, pembayaran, acara, peserta, dan riwayat perubahan. Password tidak ikut. Unduh sebulan sekali dan setiap sebelum perubahan besar. Berkas ini memuat nomor HP anggota, jadi jangan dibagikan sembarangan.</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={backup} disabled={busy}>{busy ? 'Menyiapkan...' : 'Unduh cadangan sekarang'}</button>
        </div>

        <div className="card" style={{ marginTop: 16 }}>
          <h2 className="pf-h">2. Periksa berkas bukti dan foto</h2>
          <p className="text-secondary" style={{ fontSize: 14, marginTop: 0 }}>Mencocokkan bukti transfer, foto galeri, dan notulensi yang tercatat dengan berkas yang benar-benar ada di server.</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={check} disabled={checking}>{checking ? 'Memeriksa...' : 'Periksa sekarang'}</button>

          {chk && (
            <div style={{ marginTop: 14 }} aria-live="polite">
              {chk.missingCount === 0
                ? <div className="alert alert-success">Semua {chk.referenced} berkas yang tercatat ada di server.</div>
                : <div className="alert alert-danger" role="alert"><b>{chk.missingCount} dari {chk.referenced} berkas hilang dari server.</b> Datanya masih ada, tetapi gambar atau filenya tidak bisa dibuka.</div>}
              <p className="text-secondary" style={{ fontSize: 13.5 }}>Isi folder penyimpanan: {chk.files} berkas ({String(chk.megabytes).replace('.', ',')} MB).</p>
              {!chk.customDirectory && (
                <div className="alert" style={{ background: '#FFF6E0', border: '1px solid #F2D48A', color: '#5C4100' }}>
                  <b>Penyimpanan belum memakai volume tetap.</b>
                  <p style={{ margin: '6px 0 0', fontSize: 14 }}>Berkas disimpan di folder bawaan server. Di Railway, folder ini bisa kosong lagi saat server dibuat ulang atau dideploy. Pasang Volume di layanan backend, lalu isi variabel <code>UPLOAD_DIR</code> dengan lokasi volume tersebut (misalnya <code>/data/uploads</code>).</p>
                </div>
              )}
              {chk.missing.length > 0 && (
                <ul className="ps-units" style={{ marginTop: 12 }}>
                  {chk.missing.map((m, i) => (
                    <li key={i} className="ps-unit"><div className="ps-unit-main"><b>{m.kind}</b><div className="text-secondary" style={{ fontSize: 13 }}>{m.label} · {dateText(m.at)}</div></div></li>
                  ))}
                </ul>
              )}
              {chk.missingCount > chk.missing.length && <p className="text-secondary" style={{ fontSize: 13 }}>Menampilkan {chk.missing.length} pertama.</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
