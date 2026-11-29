'use client';

import { useState } from 'react';
import { useParams, useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch, getToken } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';

export default function PayPage() {
  const ready = useAuthGuard();
  const { id } = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();

  const periodId = searchParams.get('periodId');
  const amount = searchParams.get('amount');
  const businessName = searchParams.get('name') || 'unit usaha ini';

  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [reference, setReference] = useState('');
  const [copied, setCopied] = useState(false);

  function handleCopyAccount() {
    navigator.clipboard.writeText('1400082001729');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!file) return setError('Pilih file bukti transfer dulu.');

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const uploadRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/uploads-api/proof`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) throw new Error(uploadData.error || 'Upload gagal.');

      const created = await apiFetch('/payments/manual', {
        method: 'POST',
        body: JSON.stringify({
          businessUnitId: id,
          periodId,
          amount: Number(amount),
          proofUrl: uploadData.url,
        }),
      });

      setReference(created.reference || '');
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div className="page">
        <Link href="/dashboard" className="text-secondary" style={{ fontSize: 13.5, fontWeight: 500 }}>
          ← Kembali ke Dashboard
        </Link>

        <h1 className="page-title" style={{ marginTop: 16 }}>Bayar iuran</h1>
        <p className="page-subtitle">
          {businessName} · Rp{Number(amount || 0).toLocaleString('id-ID')}
        </p>

        {done ? (
          <div className="card confirm-panel" role="status">
            <div className="confirm-title">Bukti transfer diterima</div>
            {reference && (
              <p className="confirm-ref">Nomor referensi: <strong>{reference}</strong></p>
            )}
            <div className="confirm-sum">
              {businessName} · Rp{Number(amount || 0).toLocaleString('id-ID')}
            </div>

            <h2 className="confirm-h">Apa yang terjadi berikutnya</h2>
            <ol className="confirm-steps">
              <li>Admin DPC Surabaya mencocokkan bukti transfer dengan mutasi rekening.</li>
              <li>Status unit usaha berubah dari <em>Menunggu verifikasi</em> menjadi <strong>Lunas</strong>, biasanya dalam 1–3 hari kerja.</li>
              <li>Kamu tidak perlu mengirim bukti lagi. Simpan nomor referensi di atas bila perlu bertanya.</li>
            </ol>

            <div className="row" style={{ gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
              <Link href="/dashboard"><button className="btn btn-primary">Kembali ke Dashboard</button></Link>
              <Link href="/kontak"><button className="btn btn-secondary">Hubungi sekretariat</button></Link>
            </div>
          </div>
        ) : (
          <>
            <div className="card" style={{ marginBottom: 16 }}>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginBottom: 10 }}>
                Transfer manual ke rekening berikut, lalu upload bukti transfernya di bawah.
              </p>
              <div className="row-between" style={{ marginBottom: 2 }}>
                <p style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Bank Mandiri - No. Rek 1400082001729</p>
                <button type="button" onClick={handleCopyAccount} className="btn btn-secondary btn-sm">
                  {copied ? 'Tersalin!' : 'Salin'}
                </button>
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>a.n. Hiswana Migas</p>
            </div>

            <div className="card" style={{ marginBottom: 16, opacity: 0.55 }}>
              <p style={{ fontSize: 13.5, marginBottom: 8 }}>Mau bayar instan pakai QRIS / Virtual Account?</p>
              <button className="btn btn-secondary btn-sm" disabled>QRIS / VA (belum tersedia)</button>
            </div>

            <div className="card">
              <form onSubmit={handleSubmit}>
                <div className="field" style={{ marginBottom: 14 }}>
                  <label className="label" htmlFor="proof">Bukti transfer (foto/screenshot)</label>
                  <input
                    id="proof"
                    className="input"
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setFile(e.target.files[0])}
                  />
                </div>
                {error && <div className="alert alert-danger">{error}</div>}
                <button disabled={uploading} className="btn btn-primary btn-full" type="submit">
                  {uploading ? 'Mengunggah...' : 'Kirim bukti transfer'}
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
