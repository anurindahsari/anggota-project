'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch, fileUrl } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';

const REASONS = [
  'Nominal tidak sesuai dengan mutasi rekening',
  'Transfer belum masuk di mutasi rekening',
  'Bukti transfer tidak terbaca',
];

const fmt = (n) => Math.round(Number(n || 0)).toLocaleString('id-ID');
const when = (d) =>
  d ? new Date(d).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) : '';

function Proof({ url }) {
  const [failed, setFailed] = useState(false);
  if (!url) return <div className="proof-fallback"><b>Tidak ada bukti terlampir.</b><span>Minta pemilik mengunggah ulang bukti transfernya.</span></div>;
  if (/\.pdf$/i.test(url)) {
    return (
      <a href={fileUrl(url)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
        Buka bukti (PDF)
      </a>
    );
  }
  if (failed) {
    return (
      <div className="proof-fallback" role="alert">
        <b>Gambar bukti tidak bisa dimuat.</b>
        <span>Berkasnya mungkin hilang dari penyimpanan. Coba buka langsung, atau tolak dan minta pemilik mengunggah ulang.</span>
        <a href={fileUrl(url)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">Coba buka berkas</a>
      </div>
    );
  }
  return (
    <a href={fileUrl(url)} target="_blank" rel="noopener noreferrer" title="Buka ukuran penuh" aria-label="Buka bukti transfer ukuran penuh">
      <img src={fileUrl(url)} alt="Bukti transfer" className="adm-proof" loading="lazy" onError={() => setFailed(true)} />
    </a>
  );
}

export default function ApprovePembayaranPage() {
  const ready = useAuthGuard();
  const [payments, setPayments] = useState(null);
  const [recent, setRecent] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [confirmId, setConfirmId] = useState(null); // langkah kedua untuk approve
  const [rejectId, setRejectId] = useState(null);
  const [reason, setReason] = useState('');
  const [q, setQ] = useState('');
  const [showRecent, setShowRecent] = useState(false);

  async function load() {
    try {
      const [p, r] = await Promise.all([apiFetch('/payments/pending'), apiFetch('/payments/recent')]);
      setPayments(p.payments);
      setRecent(r.payments);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (!ready) return;
    load();
  }, [ready]);

  async function act(id, path, body, okMessage) {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      await apiFetch(`/payments/${id}/${path}`, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
      setNotice(okMessage);
      setConfirmId(null);
      setRejectId(null);
      setReason('');
      await load();
    } catch (err) {
      setError(err.message);
      if (err.status === 409) load(); // sudah diproses admin lain: segarkan daftar
    } finally {
      setBusyId(null);
    }
  }

  const visible = useMemo(() => {
    if (!payments) return null;
    const text = q.trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    if (!text) return payments;
    return payments.filter(
      (p) =>
        [p.business_name, p.owner_name, p.unit_number, p.period_name].some((v) => String(v || '').toLowerCase().includes(text)) ||
        (digits.length >= 3 && String(Math.round(Number(p.total_transfer))).includes(digits))
    );
  }, [payments, q]);

  const exactTotal = q.replace(/\D/g, '');

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page-wide pgx">
        <h1 className="page-title">Verifikasi pembayaran</h1>
        <p className="page-subtitle">
          Cocokkan <strong>total transfer</strong> tiap pengajuan dengan mutasi rekening, lalu setujui atau tolak.
          Ketik nominal dari mutasi di kolom cari untuk langsung menemukan pengirimnya.
        </p>

        <p style={{ marginTop: 12 }}><Link href="/admin/pembayaran/catat" className="btn btn-secondary btn-sm">Catat pembayaran tunai atau manual</Link></p>

        {error && <div className="alert alert-danger mt-24" role="alert">{error}</div>}
        {notice && <div className="alert alert-success mt-24" role="status">{notice}</div>}

        <div className="field" style={{ marginTop: 20 }}>
          <label className="label" htmlFor="cari">Cari nominal, nama usaha, atau nama pemilik</label>
          <input
            id="cari"
            className="input"
            inputMode="search"
            placeholder="mis. 500047 atau PT Purbaya"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>

        {!payments && !error && <div className="text-muted">Memuat...</div>}
        {payments && payments.length === 0 && (
          <div className="card text-muted">Tidak ada pembayaran yang menunggu verifikasi.</div>
        )}
        {payments && payments.length > 0 && visible.length === 0 && (
          <div className="card text-muted">Tidak ada pengajuan yang cocok dengan “{q}”.</div>
        )}

        <div className="stack">
          {visible && visible.map((p) => {
            const total = Math.round(Number(p.total_transfer));
            const exact = exactTotal.length >= 3 && String(total) === exactTotal;
            const busy = busyId === p.id;
            return (
              <article className={`card adm-pay ${exact ? 'is-match' : ''}`} key={p.id}>
                <div className="adm-pay-proof"><Proof url={p.proof_url} /></div>
                <div className="adm-pay-main">
                <div className="adm-pay-head">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, marginBottom: 2 }}>{p.business_name}</div>
                    <div className="text-secondary" style={{ fontSize: 13 }}>
                      {p.owner_name} · {p.business_type}{p.unit_number ? ` · ${p.unit_number}` : ''}
                    </div>
                    <div className="text-muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                      {p.period_name} · dikirim {when(p.submitted_at)}
                    </div>
                  </div>
                  <div className="adm-total">
                    <div className="adm-total-label">Harus cocok dengan mutasi</div>
                    <div className="adm-total-value">Rp{fmt(total)}</div>
                    <div className="text-secondary" style={{ fontSize: 12.5 }}>
                      {p.unique_code > 0
                        ? `iuran Rp${fmt(p.amount)} + kode ${p.unique_code}`
                        : `iuran Rp${fmt(p.amount)} (pengajuan lama, tanpa kode unik)`}
                    </div>
                  </div>
                </div>

                {rejectId === p.id ? (
                  <div className="adm-reject">
                    <label className="label" htmlFor={`alasan-${p.id}`}>Alasan penolakan (dikirim ke pemilik)</label>
                    <div className="adm-chips">
                      {REASONS.map((r) => (
                        <button key={r} type="button" className="btn btn-secondary btn-sm" onClick={() => setReason(r)}>{r}</button>
                      ))}
                    </div>
                    <textarea
                      id={`alasan-${p.id}`}
                      className="input"
                      rows={2}
                      maxLength={300}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Tulis alasannya"
                    />
                    <div className="adm-actions">
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={busy || reason.trim().length < 3}
                        onClick={() => act(p.id, 'reject', { reason }, 'Pengajuan ditolak dan pemilik sudah diberi tahu.')}
                      >
                        {busy ? 'Memproses...' : 'Kirim penolakan'}
                      </button>
                      <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => { setRejectId(null); setReason(''); }}>Batal</button>
                    </div>
                  </div>
                ) : (
                  <div className="adm-actions">
                    {confirmId === p.id ? (
                      <>
                        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => act(p.id, 'approve', null, 'Pembayaran disetujui dan pemilik sudah diberi tahu.')}>
                          {busy ? 'Memproses...' : `Ya, Rp${fmt(total)} sudah masuk`}
                        </button>
                        <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirmId(null)}>Batal</button>
                      </>
                    ) : (
                      <>
                        <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => setConfirmId(p.id)}>Setujui</button>
                        <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => { setRejectId(p.id); setConfirmId(null); }}>Tolak</button>
                      </>
                    )}
                  </div>
                )}
                </div>
              </article>
            );
          })}
        </div>

        {recent && recent.length > 0 && (
          <div style={{ marginTop: 32 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => setShowRecent((v) => !v)} aria-expanded={showRecent}>
              {showRecent ? 'Sembunyikan' : 'Lihat'} keputusan terakhir ({recent.length})
            </button>
            {showRecent && (
              <div className="list" style={{ marginTop: 12 }}>
                {recent.map((p) => (
                  <div className="list-item" key={p.id} style={{ alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="list-item-title">{p.business_name}</div>
                      <div className="list-item-meta">
                        Rp{fmt(p.total_transfer)} · {p.period_name} · {when(p.verified_at)}
                      </div>
                      {p.status === 'rejected' && p.reject_reason && (
                        <div className="list-item-meta" style={{ color: 'var(--danger)' }}>Alasan: {p.reject_reason}</div>
                      )}
                    </div>
                    <span className={`badge ${p.status === 'verified' ? 'badge-success' : 'badge-danger'}`}>
                      {p.status === 'verified' ? 'Disetujui' : 'Ditolak'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
