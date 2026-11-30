'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch } from '../../../../lib/api';
import { useAuthGuard } from '../../../../lib/useAuthGuard';
import PublicNav from '../../../../components/PublicNav';
import { formatPhone } from '../../../../lib/format';

const when = (d) => new Date(d).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function DetailPesanPage() {
  const ready = useAuthGuard();
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const load = () => apiFetch(`/admin/tickets/${id}`).then((x) => { setD(x); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { if (ready && id) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ready, id]);

  async function reply(e) {
    e.preventDefault();
    setBusy(true); setError(''); setNote('');
    try { const r = await apiFetch(`/admin/tickets/${id}/reply`, { method: 'POST', body: JSON.stringify({ message: msg, status: done ? 'selesai' : 'diproses' }) }); setNote(r.message); setMsg(''); await load(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function setStatus(status) {
    try { await apiFetch(`/admin/tickets/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }); await load(); } catch (err) { setError(err.message); }
  }

  if (!ready) return null;
  const t = d?.ticket;
  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin/pesan" className="backlink"><span aria-hidden="true">←</span> Kembali ke Pesan masuk</Link>
      </div>
      <div className="page pgx">
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {!d && !error && <div className="text-muted">Memuat...</div>}
        {t && (
          <>
            <h1 className="page-title">{t.name}</h1>
            <p className="page-subtitle">{t.category_label} · {t.code} · {t.status === 'baru' ? 'Baru' : t.status === 'selesai' ? 'Selesai' : 'Diproses'}</p>
            <div className="card" style={{ marginBottom: 14 }}>
              <dl className="kv">
                <dt>Nomor WhatsApp</dt><dd><a href={`https://wa.me/${t.phone}`} target="_blank" rel="noopener noreferrer">{formatPhone(t.phone)}</a></dd>
                <dt>Badan usaha</dt><dd>{t.business_name || '-'}</dd>
                <dt>Data anggota</dt><dd>{d.member ? <>Cocok dengan <b>{d.member.full_name}</b>{d.member.units ? ` (${d.member.units})` : ''}</> : 'Nomor ini belum terdaftar sebagai anggota'}</dd>
              </dl>
            </div>

            <div className="tk-thread">
              {d.messages.map((m, i) => (
                <div key={i} className={'tk-msg ' + (m.author === 'admin' ? 'tk-admin' : 'tk-user')}>
                  <div className="tk-who">{m.author === 'admin' ? (m.admin_name || 'Admin') : t.name}<span>{when(m.created_at)}</span></div>
                  <p>{m.body}</p>
                </div>
              ))}
            </div>

            <form onSubmit={reply} className="card" style={{ marginTop: 16 }}>
              <label className="label" htmlFor="tk-reply">Jawaban</label>
              <textarea id="tk-reply" className="input" rows={5} maxLength={3000} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Tulis jawaban yang jelas. Pengirim membacanya di web." />
              <label className="check"><input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} /> Tandai selesai setelah dijawab</label>
              {error && <div className="alert alert-danger" role="alert">{error}</div>}
              {note && <div className="alert alert-success" role="status">{note}</div>}
              <div className="adm-actions">
                <button type="submit" className="btn btn-primary btn-sm" disabled={busy || msg.trim().length < 2}>{busy ? 'Mengirim...' : 'Kirim jawaban'}</button>
                {t.status !== 'selesai' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStatus('selesai')}>Tandai selesai tanpa jawaban</button>}
                {t.status === 'selesai' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStatus('diproses')}>Buka kembali</button>}
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
