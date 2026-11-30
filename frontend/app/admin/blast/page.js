'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';

export default function BlastAdminPage() {
  const ready = useAuthGuard();
  const [events, setEvents] = useState([]);
  const [targetFilter, setTargetFilter] = useState('unpaid');
  const [eventId, setEventId] = useState('');
  const [message, setMessage] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const TARGETS = { all: 'semua pemilik', unpaid: 'pemilik yang belum bayar iuran', registered_event: 'peserta acara yang dipilih' };

  useEffect(() => {
    if (!ready) return;
    apiFetch('/events/upcoming').then((data) => setEvents(data.events));
  }, [ready]);

  function handleAsk(e) {
    e.preventDefault();
    setError(''); setResult('');
    if (!message.trim()) return setError('Pesan wajib diisi.');
    if (targetFilter === 'registered_event' && !eventId) return setError('Pilih acaranya dulu.');
    setConfirming(true);
  }

  async function handleSend() {
    setConfirming(false);
    setLoading(true);
    try {
      const data = await apiFetch('/blast', { method: 'POST', body: JSON.stringify({ targetFilter, eventId: eventId || null, message }) });
      setResult(data.message); setMessage('');
    } catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page pgx">
      <h1 className="page-title">Kirim pesan ke anggota</h1>
      <p className="page-subtitle">Pesan dikirim lewat WhatsApp ke anggota yang kamu pilih. Pesan yang sudah terkirim tidak bisa ditarik kembali.</p>

      <form onSubmit={handleAsk}>
        <div className="field">
          <label className="label" htmlFor="target">Kirim ke</label>
          <select id="target" className="input" value={targetFilter} onChange={(e) => setTargetFilter(e.target.value)}>
            <option value="all">Semua pemilik</option>
            <option value="unpaid">Pemilik yang belum bayar iuran</option>
            <option value="registered_event">Peserta acara tertentu</option>
          </select>
        </div>

        {targetFilter === 'registered_event' && (
          <div className="field">
            <label className="label" htmlFor="event">Pilih acara</label>
            <select id="event" className="input" value={eventId} onChange={(e) => setEventId(e.target.value)}>
              <option value="">Pilih acara...</option>
              {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
            </select>
          </div>
        )}

        <div className="field">
          <label className="label" htmlFor="msg">Pesan</label>
          <textarea id="msg" className="input" rows={5} maxLength={1000} placeholder="Tulis pesan singkat dan jelas" value={message} onChange={(e) => setMessage(e.target.value)} />
          <div className="text-secondary" style={{ fontSize: 12.5, marginTop: 4, textAlign: 'right' }}>{message.length}/1000</div>
        </div>

        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {result && <div className="alert alert-success" role="status">{result}</div>}
        {confirming && (
          <div className="alert alert-warning" role="alertdialog" aria-label="Konfirmasi kirim pesan" style={{ background: '#FFF6E0', border: '1px solid #F2D48A', color: '#5C4100' }}>
            <b>Kirim pesan ini ke {TARGETS[targetFilter]}?</b>
            <p style={{ margin: '6px 0 12px', whiteSpace: 'pre-wrap' }}>{message}</p>
            <div className="adm-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSend}>Ya, kirim sekarang</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirming(false)}>Kembali mengedit</button>
            </div>
          </div>
        )}

        <button disabled={loading || confirming} type="submit" className="btn btn-primary btn-full">
          {loading ? 'Mengirim...' : 'Periksa dan kirim'}
        </button>
      </form>
    </div>
    </div>
  );
}
