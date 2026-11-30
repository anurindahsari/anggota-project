'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch } from '../../../lib/api';
import PublicNav from '../../../components/PublicNav';

const STATUS = { baru: ['Menunggu dibaca', 'warn'], diproses: ['Sedang ditangani', ''], selesai: ['Selesai', 'ok'] };
const when = (d) => new Date(d).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function PesanSayaPage() {
  const { token } = useParams();
  const [t, setT] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState('');

  const load = () => apiFetch(`/tickets/${token}`).then((d) => { setT(d.ticket); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [token]);

  async function send(e) {
    e.preventDefault();
    setBusy(true); setError(''); setOk('');
    try { await apiFetch(`/tickets/${token}/reply`, { method: 'POST', body: JSON.stringify({ message: msg }) }); setMsg(''); setOk('Pesan tambahan terkirim.'); await load(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  return (
    <div>
      <PublicNav />
      <div className="page pgx" style={{ paddingTop: 96 }}>
        {error && !t && <div className="alert alert-danger" role="alert">{error} <Link href="/kontak#pesan">Tinggalkan pesan baru</Link></div>}
        {!t && !error && <div className="text-muted">Memuat...</div>}
        {t && (
          <>
            <h1 className="page-title">Pesan {t.code}</h1>
            <p className="page-subtitle">{t.category_label} · dikirim {when(t.created_at)} · <span className={'pill ' + STATUS[t.status][1]}>{STATUS[t.status][0]}</span></p>
            <p className="text-secondary" style={{ fontSize: 13.5 }}>Simpan halaman ini. Jawaban sekretariat akan muncul di sini, dan kami kabari lewat WhatsApp.</p>

            <div className="tk-thread" aria-live="polite">
              {t.messages.map((m, i) => (
                <div key={i} className={'tk-msg ' + (m.author === 'admin' ? 'tk-admin' : 'tk-user')}>
                  <div className="tk-who">{m.author === 'admin' ? 'Sekretariat Hiswana Migas' : t.name}<span>{when(m.created_at)}</span></div>
                  <p>{m.body}</p>
                </div>
              ))}
            </div>

            <form onSubmit={send} className="card" style={{ marginTop: 16 }}>
              <label className="label" htmlFor="tk-more">{t.status === 'selesai' ? 'Masih ada yang ingin ditanyakan?' : 'Tambah keterangan'}</label>
              <textarea id="tk-more" className="input" rows={3} maxLength={2000} value={msg} onChange={(e) => setMsg(e.target.value)} />
              {error && <div className="alert alert-danger" role="alert" style={{ marginTop: 10 }}>{error}</div>}
              {ok && <div className="alert alert-success" role="status" style={{ marginTop: 10 }}>{ok}</div>}
              <button type="submit" className="btn btn-primary btn-sm" style={{ marginTop: 10 }} disabled={busy || msg.trim().length < 2}>{busy ? 'Mengirim...' : 'Kirim'}</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
