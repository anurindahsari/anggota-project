'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiFetch, downloadFile } from '../../../../lib/api';
import { useAuthGuard } from '../../../../lib/useAuthGuard';
import PublicNav from '../../../../components/PublicNav';
import { formatPhone } from '../../../../lib/format';

const STATUSES = [['semua', 'Semua'], ['hadir', 'Hadir'], ['belum', 'Belum hadir']];
const when = (d) => new Date(d).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function PesertaAcaraPage() {
  const ready = useAuthGuard();
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('semua');
  const [term, setTerm] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [undoFor, setUndoFor] = useState('');
  const [dl, setDl] = useState(false);

  async function load() {
    try { setData(await apiFetch(`/admin/events/${id}/attendees`)); setError(''); }
    catch (e) { setError(e.message); }
  }
  useEffect(() => { if (ready && id) load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ready, id]);

  const shown = useMemo(() => {
    if (!data) return [];
    const q = term.trim().toLowerCase();
    return data.attendees.filter((a) =>
      (status === 'semua' || (status === 'hadir' ? a.attended : !a.attended)) &&
      (!q || `${a.full_name} ${a.units || ''} ${a.phone || ''}`.toLowerCase().includes(q)));
  }, [data, status, term]);

  async function mark(a, undo) {
    setBusy(a.registration_id); setNote(''); setUndoFor('');
    try {
      const d = await apiFetch(`/admin/events/${id}/attendees/${a.registration_id}/checkin`, { method: undo ? 'DELETE' : 'POST' });
      setNote(d.message); await load();
    } catch (e) { setNote(e.message); } finally { setBusy(''); }
  }
  async function download() {
    setDl(true); setNote('');
    try { await downloadFile(`/admin/events/${id}/attendees.xlsx`, 'peserta.xlsx'); } catch (e) { setNote(e.message); } finally { setDl(false); }
  }

  if (!ready) return null;
  const c = data?.counts;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin/acara" className="backlink"><span aria-hidden="true">←</span> Kembali ke Kelola acara</Link>
      </div>
      <div className="page-wide pgx">
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {!data && !error && <div className="text-muted">Memuat...</div>}
        {data && (
          <>
            <h1 className="page-title">{data.event.title}</h1>
            <p className="page-subtitle">{new Date(data.event.event_date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })}{data.event.location ? ` · ${data.event.location}` : ''}</p>

            <div className="at-stats">
              <div className="card at-stat"><b>{c.registered}</b><span>terdaftar</span></div>
              <div className="card at-stat"><b>{c.attended}</b><span>hadir ({c.pct}%)</span></div>
              <div className="card at-stat"><b>{c.notAttended}</b><span>belum hadir</span></div>
              <div className="card at-stat"><b>{data.feedback.avg ? `${String(data.feedback.avg).replace('.', ',')} ★` : '-'}</b><span>{data.feedback.count ? `nilai dari ${data.feedback.count} masukan` : 'belum ada masukan'}</span></div>
            </div>

            <div className="seg" role="group" aria-label="Status kehadiran" style={{ margin: '16px 0 12px' }}>
              {STATUSES.map(([k, t]) => <button key={k} type="button" aria-pressed={status === k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{t}</button>)}
            </div>
            <div className="field" style={{ marginBottom: 12 }}>
              <label className="label" htmlFor="at-q">Cari peserta</label>
              <input id="at-q" className="input" type="search" placeholder="Nama, unit usaha, atau HP" value={term} onChange={(e) => setTerm(e.target.value)} />
            </div>
            <div role="status" aria-live="polite" className="text-secondary" style={{ fontSize: 13.5, minHeight: 20, marginBottom: 6 }}>{note}</div>

            {data.attendees.length === 0 && <div className="card text-secondary"><b style={{ color: 'var(--text-primary)' }}>Belum ada yang mendaftar.</b><br />Peserta muncul di sini setelah anggota menekan &ldquo;Konfirmasi hadir&rdquo; di halaman acara.</div>}
            {data.attendees.length > 0 && shown.length === 0 && <div className="card text-secondary">Tidak ada peserta yang cocok.</div>}
            <ul className="ps-units">
              {shown.map((a) => (
                <li key={a.registration_id} className="ps-unit">
                  <div className="ps-unit-main">
                    <b>{a.full_name}</b>
                    <div className="text-secondary" style={{ fontSize: 13 }}>{a.units || 'Belum punya unit usaha'}</div>
                    <div className="text-secondary" style={{ fontSize: 13 }}>{a.phone ? formatPhone(a.phone) : 'Nomor HP belum ada'} · daftar {when(a.registered_at)}</div>
                    {a.rating && <div style={{ fontSize: 13, marginTop: 4 }}>Nilai {a.rating} ★{a.comment ? `: ${a.comment}` : ''}</div>}
                  </div>
                  <div className="ps-unit-amt">
                    {a.attended ? <span className="pill ok">Hadir{a.checked_in_at ? ` ${when(a.checked_in_at)}` : ''}</span> : <span className="pill mute">Belum hadir</span>}
                    {!a.attended && <button type="button" className="btn btn-secondary btn-sm" disabled={busy === a.registration_id} onClick={() => mark(a, false)}>{busy === a.registration_id ? 'Mencatat...' : 'Catat hadir'}</button>}
                    {a.attended && undoFor !== a.registration_id && <button type="button" className="ad-linkbtn" onClick={() => setUndoFor(a.registration_id)}>Salah catat?</button>}
                    {a.attended && undoFor === a.registration_id && (
                      <span className="adm-actions">
                        <button type="button" className="btn btn-secondary btn-sm" disabled={busy === a.registration_id} onClick={() => mark(a, true)}>Ya, batalkan hadir</button>
                        <button type="button" className="ad-linkbtn" onClick={() => setUndoFor('')}>Tidak</button>
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div className="adm-actions" style={{ marginTop: 14 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={download} disabled={dl || data.attendees.length === 0}>{dl ? 'Menyiapkan...' : 'Unduh daftar peserta (Excel)'}</button>
              <Link href="/checkin" className="btn btn-secondary btn-sm">Buka check-in QR</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
