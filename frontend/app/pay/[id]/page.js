'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { apiFetch, apiUpload } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';
import FilePicker from '../../../components/FilePicker';

const BANK = { name: 'Bank Mandiri', number: '1400082001729', holder: 'Hiswana Migas' };
const MAX_BYTES = 5 * 1024 * 1024;

const fmt = (n) => Number(n || 0).toLocaleString('id-ID');

// Total transfer dengan angka kode unik di ujungnya diberi penanda, supaya jelas bagian mana yang tambahan.
function TotalAmount({ total, code }) {
  const text = fmt(total);
  const n = 3; // kode unik < 1000, tampilkan sebagai satu kelompok ribuan terakhir
  return (
    <span>
      Rp{text.slice(0, -n)}<mark className="pay-code">{text.slice(-n)}</mark>
    </span>
  );
}

export default function PayPage() {
  const ready = useAuthGuard();
  const { id } = useParams();
  const searchParams = useSearchParams();
  const periodId = searchParams.get('periodId');
  const fallbackName = searchParams.get('name') || 'unit usaha ini';

  const [intent, setIntent] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [loadStatus, setLoadStatus] = useState(0);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    if (!ready) return;
    if (!periodId) {
      setLoadError('Periode iuran tidak ditemukan. Buka halaman ini dari Dashboard.');
      return;
    }
    apiFetch('/payments/intent', {
      method: 'POST',
      body: JSON.stringify({ businessUnitId: id, periodId }),
    })
      .then(setIntent)
      .catch((err) => { setLoadError(err.message); setLoadStatus(err.status || 0); });
  }, [ready, id, periodId]);

  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function copy(key, text) {
    try { navigator.clipboard.writeText(text); } catch { /* browser lama: abaikan */ }
    setCopied(key);
    setTimeout(() => setCopied(''), 1800);
  }

  function handleFile(e) {
    const f = e.target.files[0] || null;
    setError('');
    if (f && f.size > MAX_BYTES) {
      setFile(null);
      e.target.value = '';
      return setError('Ukuran file maksimal 5 MB. Coba foto ulang dengan kualitas lebih rendah.');
    }
    setFile(f);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!file) return setError('Pilih file bukti transfer dulu.');

    setUploading(true);
    try {
      const uploaded = await apiUpload('/uploads-api/proof', file);
      const created = await apiFetch('/payments/manual', {
        method: 'POST',
        body: JSON.stringify({ paymentId: intent.paymentId, proofUrl: uploaded.url }),
      });
      setDone(created);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  if (!ready) return null;

  const name = intent?.businessName || fallbackName;

  return (
    <div>
      <PublicNav />
      <div className="page pgx">
        <Link href="/dashboard" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard</Link>

        <h1 className="page-title" style={{ marginTop: 16 }}>Bayar iuran</h1>
        <p className="page-subtitle">{name}</p>

        {loadError && (
          <div className={`alert ${loadStatus === 409 ? 'alert-info' : 'alert-danger'}`} role={loadStatus === 409 ? 'status' : 'alert'} style={loadStatus === 409 ? { background: 'var(--brand-soft)', border: '1px solid #CBD5FF', color: '#1F2F7A' } : undefined}>
            <b style={{ display: 'block', marginBottom: 4 }}>{loadStatus === 409 ? 'Pembayaran sedang diperiksa' : 'Halaman ini belum bisa dibuka'}</b>
            {loadError}
            <div style={{ marginTop: 12 }}>
              <Link href="/dashboard" className="btn btn-secondary btn-sm">Kembali ke Iuran saya</Link>
            </div>
          </div>
        )}

        {!loadError && !intent && <div className="text-muted">Menyiapkan nominal transfer...</div>}

        {intent && done && (
          <div className="card confirm-panel" role="status">
            <div className="confirm-title">Bukti transfer diterima</div>
            {done.reference && <p className="confirm-ref">Nomor referensi: <strong>{done.reference}</strong></p>}
            <div className="confirm-sum">
              {name} · Rp{fmt(done.totalTransfer || intent.totalTransfer)}
            </div>

            <h2 className="confirm-h">Apa yang terjadi berikutnya</h2>
            <ol className="confirm-steps">
              <li>Admin DPC Surabaya mencocokkan nominal <strong>Rp{fmt(done.totalTransfer || intent.totalTransfer)}</strong> dengan mutasi rekening.</li>
              <li>Status berubah dari <em>Menunggu verifikasi</em> menjadi <strong>Lunas</strong>, biasanya dalam 1–3 hari kerja.</li>
              <li>Hasilnya muncul sebagai pemberitahuan di halaman Iuran saya{' '}
                (dan dikirim ke email badan usaha bila sudah terisi). Kamu tidak perlu mengirim bukti lagi.</li>
            </ol>

            <div className="row" style={{ gap: 10, flexWrap: 'wrap', marginTop: 16 }}>
              <Link href="/dashboard" className="btn btn-primary">Kembali ke Iuran saya</Link>
              <Link href="/kontak" className="btn btn-secondary">Hubungi sekretariat</Link>
            </div>
          </div>
        )}

        {intent && !done && (
          <>
            <section className="card pay-step" aria-labelledby="pay-s1">
              <h2 id="pay-s1" className="pay-step-title"><span className="pay-step-no">1</span>Transfer sesuai nominal ini</h2>

              <div className="pay-total">
                <div className="pay-total-label">Total yang harus ditransfer</div>
                <div className="pay-total-value"><TotalAmount total={intent.totalTransfer} code={intent.uniqueCode} /></div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => copy('total', String(intent.totalTransfer))}
                >
                  {copied === 'total' ? 'Tersalin!' : 'Salin nominal'}
                </button>
              </div>

              <dl className="pay-rows">
                <div><dt>Iuran</dt><dd>Rp{fmt(intent.baseAmount)}</dd></div>
                <div><dt>Kode unik</dt><dd>+ Rp{fmt(intent.uniqueCode)}</dd></div>
              </dl>

              <p className="pay-note">
                Kode unik membantu admin mencocokkan transfermu dengan mutasi rekening, sehingga
                verifikasi lebih cepat. Iuran yang tercatat tetap Rp{fmt(intent.baseAmount)}.
              </p>

              <div className="pay-bank">
                <div>
                  <div className="pay-bank-name">{BANK.name} · {BANK.number}</div>
                  <div className="text-secondary" style={{ fontSize: 13.5 }}>a.n. {BANK.holder}</div>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => copy('rek', BANK.number)}>
                  {copied === 'rek' ? 'Tersalin!' : 'Salin rekening'}
                </button>
              </div>

              {intent.expiresAt && (
                <p className="text-muted" style={{ fontSize: 12.5, marginTop: 12 }}>
                  Kode ini berlaku sampai {new Date(intent.expiresAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })}.
                  Kalau halaman ini dibuka lagi, kodenya tetap sama.
                </p>
              )}
            </section>

            <section className="card pay-step" aria-labelledby="pay-s2">
              <h2 id="pay-s2" className="pay-step-title"><span className="pay-step-no">2</span>Unggah bukti transfer</h2>
              <form onSubmit={handleSubmit}>
                <div className="field" style={{ marginBottom: 14 }}>
                  <label className="label" htmlFor="proof">Foto atau tangkapan layar bukti (JPG, PNG, WEBP, atau PDF, maks. 5 MB)</label>
                  <FilePicker id="proof" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={handleFile} names={file ? [file.name] : []} />
                </div>
                {preview && <img src={preview} alt="Pratinjau bukti transfer" className="pay-preview" />}
                {file && !preview && <p className="text-secondary" style={{ fontSize: 13.5, marginBottom: 12 }}>Berkas dipilih: {file.name}</p>}
                {error && <div className="alert alert-danger" role="alert">{error}</div>}
                <button disabled={uploading || !file} className="btn btn-primary btn-full" type="submit">
                  {uploading ? 'Mengunggah...' : 'Kirim bukti transfer'}
                </button>
              </form>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
