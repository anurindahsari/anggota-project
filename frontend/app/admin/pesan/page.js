'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';

const TABS = [['baru', 'Baru'], ['diproses', 'Diproses'], ['selesai', 'Selesai'], ['semua', 'Semua']];
const ago = (d) => new Date(d).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function PesanMasukPage() {
  const ready = useAuthGuard();
  const [status, setStatus] = useState('baru');
  const [term, setTerm] = useState('');
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { const t = setTimeout(() => setQ(term.trim()), 300); return () => clearTimeout(t); }, [term]);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    apiFetch(`/admin/tickets?status=${status}${q ? `&q=${encodeURIComponent(q)}` : ''}`).then((d) => live && (setData(d), setError(''))).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [ready, status, q]);

  if (!ready) return null;
  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page-wide pgx">
        <h1 className="page-title">Pesan masuk</h1>
        <p className="page-subtitle">Pertanyaan, masukan, dan kendala dari anggota. Jawab di sini; pengirim otomatis diberi tahu lewat WhatsApp.</p>

        <div className="seg" role="group" aria-label="Status pesan" style={{ marginBottom: 12 }}>
          {TABS.map(([k, t]) => <button key={k} type="button" aria-pressed={status === k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{t}{k !== 'semua' && data ? <i>{data.counts[k]}</i> : null}</button>)}
        </div>
        <div className="field" style={{ marginBottom: 12 }}>
          <label className="label" htmlFor="tk-q">Cari pesan</label>
          <input id="tk-q" className="input" type="search" placeholder="Nama, badan usaha, kode, HP, atau isi pesan" value={term} onChange={(e) => setTerm(e.target.value)} />
        </div>

        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {!data && !error && <div className="text-muted">Memuat...</div>}
        {data && data.tickets.length === 0 && <div className="card text-secondary"><b style={{ color: 'var(--text-primary)' }}>{status === 'baru' ? 'Tidak ada pesan baru.' : 'Tidak ada pesan.'}</b><br />Pesan dari halaman Kontak akan muncul di sini.</div>}
        <ul className="ps-units">
          {data && data.tickets.map((t) => (
            <li key={t.id}>
              <Link href={`/admin/pesan/${t.id}`} className="ps-unit tk-item">
                <div className="ps-unit-main">
                  <b>{t.name}</b>{t.business_name && <span className="text-secondary"> · {t.business_name}</span>}
                  <div className="text-secondary" style={{ fontSize: 13 }}>{t.category_label} · {t.code} · {ago(t.updated_at)}</div>
                  <div className="tk-snip">{t.last_author === 'admin' ? 'Anda: ' : ''}{t.last_body}</div>
                </div>
                <div className="ps-unit-amt"><span className={'pill ' + (t.status === 'baru' ? 'warn' : t.status === 'selesai' ? 'ok' : '')}>{t.status === 'baru' ? 'Baru' : t.status === 'selesai' ? 'Selesai' : 'Diproses'}</span></div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
