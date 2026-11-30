'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';
import { formatPhone } from '../../../lib/format';

const fmt = (n) => Math.round(Number(n || 0)).toLocaleString('id-ID');
const STATUS = { verified: 'Lunas', pending: 'Menunggu cek', awaiting: 'Belum kirim bukti', rejected: 'Ditolak', expired: 'Kedaluwarsa' };

export default function DataUjiPage() {
  const ready = useAuthGuard();
  const [data, setData] = useState(null);
  const [sel, setSel] = useState({ galleryIds: [], eventIds: [], ownerIds: [], paymentIds: [] });
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  async function load() {
    try { setData(await apiFetch('/admin/test-data')); } catch (e) { setError(e.message); }
  }
  useEffect(() => { if (ready) load(); }, [ready]);

  const toggle = (key, id) => setSel((s) => ({ ...s, [key]: s[key].includes(id) ? s[key].filter((x) => x !== id) : [...s[key], id] }));
  const count = sel.galleryIds.length + sel.eventIds.length + sel.ownerIds.length + sel.paymentIds.length;

  async function remove() {
    setBusy(true); setError(''); setDone('');
    try {
      const r = await apiFetch('/admin/test-data/delete', { method: 'POST', body: JSON.stringify(sel) });
      setDone(r.message); setSel({ galleryIds: [], eventIds: [], ownerIds: [], paymentIds: [] }); setTyped(''); await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  if (!ready) return null;
  const empty = data && !data.galleries.length && !data.events.length && !data.owners.length && !data.payments.length;

  const Group = ({ title, hint, items, keyName, render }) => items.length === 0 ? null : (
    <section className="card" style={{ marginBottom: 16 }}>
      <h2 className="pf-h">{title} ({items.length})</h2>
      <p className="text-secondary" style={{ fontSize: 13.5, marginBottom: 8 }}>{hint}</p>
      {items.map((it) => (
        <label className="check" key={it.id}>
          <input type="checkbox" checked={sel[keyName].includes(it.id)} onChange={() => toggle(keyName, it.id)} />
          <span>{render(it)}</span>
        </label>
      ))}
    </section>
  );

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page-wide pgx">
        <h1 className="page-title">Bersihkan data uji coba</h1>
        <p className="page-subtitle">Daftar di bawah hanya <b>tebakan</b> dari nama atau judul yang mengandung kata seperti dummy, test, tes, atau contoh. Centang hanya yang benar-benar data uji. Yang tidak dicentang tidak disentuh, dan admin tidak pernah ikut terhapus.</p>

        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {done && <div className="alert alert-success" role="status">{done}</div>}
        {!data && !error && <div className="text-muted">Memuat...</div>}
        {empty && <div className="card"><b>Tidak ada data yang tampak seperti uji coba.</b><p className="text-secondary" style={{ marginTop: 6 }}>Kalau masih ada yang tersisa dengan nama biasa, beri tahu Claude nama atau judulnya.</p></div>}

        {data && (
          <>
            <Group title="Pemilik dan unit usahanya" keyName="ownerIds" items={data.owners}
              hint="Menghapus pemilik juga menghapus semua unit usaha, pembayaran, dan bukti transfernya."
              render={(o) => <><b>{o.full_name}</b> · {formatPhone(o.phone) || 'tanpa nomor'}<br /><small className="text-secondary">{(o.units || []).join(', ') || 'Tanpa unit usaha'}</small></>} />
            <Group title="Pembayaran dan bukti transfer" keyName="paymentIds" items={data.payments}
              hint="Termasuk pembayaran bernominal di bawah Rp10.000. Periksa status dan nama sebelum mencentang."
              render={(p) => <><b>{p.business_name}</b> · Rp{fmt(p.amount)}{p.unique_code ? ` + kode ${p.unique_code}` : ''}<br /><small className="text-secondary">{STATUS[p.status] || p.status} · {new Date(p.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}{p.proof_url ? ' · ada bukti' : ' · tanpa bukti'}</small></>} />
            <Group title="Acara" keyName="eventIds" items={data.events}
              hint="Pendaftaran dan check-in acara ikut terhapus."
              render={(e) => <><b>{e.title}</b><br /><small className="text-secondary">{new Date(e.event_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} · {e.registrations} pendaftar</small></>} />
            <Group title="Postingan Galeri" keyName="galleryIds" items={data.galleries}
              hint="Foto dalam postingan ikut dilepas dari Galeri."
              render={(g) => <><b>{g.title}</b><br /><small className="text-secondary">{g.is_public ? 'Tampil di situs' : 'Tidak tampil'}</small></>} />

            {count > 0 && (
              <div className="card" style={{ position: 'sticky', bottom: 96, borderColor: '#F2D48A', background: '#FFF9EA' }}>
                <b>{count} data akan dihapus permanen.</b>
                <p className="text-secondary" style={{ fontSize: 13.5, margin: '4px 0 10px' }}>Tidak bisa dibatalkan. Ketik <b>HAPUS</b> untuk melanjutkan.</p>
                <div className="row">
                  <label className="sr-only" htmlFor="konfirmasi">Ketik HAPUS</label>
                  <input id="konfirmasi" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" placeholder="HAPUS" />
                  <button type="button" className="btn btn-danger btn-sm" disabled={busy || typed.trim() !== 'HAPUS'} onClick={remove}>{busy ? 'Menghapus...' : 'Hapus'}</button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
