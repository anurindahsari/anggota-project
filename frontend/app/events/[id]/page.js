'use client';

import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { apiFetch, openNotulensi } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';

export default function EventDetailPage() {
  const ready = useAuthGuard();
  const { id } = useParams();
  const [qrImage, setQrImage] = useState(null);
  const [unpaidUnits, setUnpaidUnits] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [event, setEvent] = useState(null);
  const [opening, setOpening] = useState(false);
  const [noteError, setNoteError] = useState('');

  useEffect(() => {
    apiFetch('/events/upcoming').then((data) => {
      const found = data.events.find((ev) => ev.id === id);
      if (found) return setEvent(found);
      return apiFetch('/events/past').then((data2) => setEvent(data2.events.find((ev) => ev.id === id)));
    });
  }, [id]);

  async function handleRegister() {
    setError('');
    setUnpaidUnits(null);
    setLoading(true);
    try {
      const data = await apiFetch(`/events/${id}/register`, { method: 'POST' });
      setQrImage(data.qrImage);
    } catch (err) {
      if (err.status === 402) setUnpaidUnits(err.payload.unpaidUnits);
      else setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleOpenNotulensi() {
    setNoteError('');
    setOpening(true);
    try {
      await openNotulensi(id);
      apiFetch(`/events/${id}/notulensi/read`, { method: 'POST' }).catch(() => {});
      setEvent((ev) => ev && { ...ev, notulensi_read: true });
    } catch (err) {
      setNoteError(err.message);
    } finally {
      setOpening(false);
    }
  }

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/events" className="text-secondary" style={{ fontSize: 13.5, fontWeight: 500 }}>
          ← Kembali ke Daftar Acara
        </Link>
      </div>
      <div className="page pgx">
      <h1 className="page-title">{event?.title || 'Konfirmasi kehadiran'}</h1>
      <p className="page-subtitle">
        {event ? `${new Date(event.event_date).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}${event.location ? ` · ${event.location}` : ''}. ` : ''}
        Semua unit usaha kamu harus lunas iuran dulu untuk bisa konfirmasi kehadiran.
      </p>

      {!qrImage && !unpaidUnits && (
        <button disabled={loading} onClick={handleRegister} className="btn btn-primary btn-full">
          {loading ? 'Memproses...' : 'Konfirmasi hadir'}
        </button>
      )}

      {error && <div className="alert alert-danger mt-24">{error}</div>}

      {qrImage && (
        <div className="card text-center">
          <p className="text-secondary" style={{ marginBottom: 14, fontSize: 13.5 }}>Kehadiran terkonfirmasi. Tunjukkan QR kehadiran ini kepada panitia saat tiba di acara.</p>
          <img src={qrImage} alt="QR kehadiran acara" style={{ width: 180, height: 180, borderRadius: 12 }} />
        </div>
      )}

      {event?.notulensi_url && (
        <div className="card mt-24">
          <div className="row-between" style={{ gap: 12, alignItems: 'center' }}>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 2 }}>Notulensi</div>
              <div className="text-secondary" style={{ fontSize: 13 }}>
                {event.notulensi_is_public ? 'Terbuka untuk umum' : 'Khusus anggota'}
                {event.notulensi_read ? ' · sudah kamu baca' : ''}
              </div>
            </div>
            <button disabled={opening} onClick={handleOpenNotulensi} className="btn btn-primary btn-sm">
              {opening ? 'Membuka...' : 'Buka notulensi'}
            </button>
          </div>
          {noteError && <div className="alert alert-danger" role="alert" style={{ marginTop: 10, marginBottom: 0 }}>{noteError}</div>}
        </div>
      )}

      {unpaidUnits && (
        <div className="mt-24">
          <div className="alert alert-danger">Masih ada unit usaha yang belum lunas iuran. Lunasi dulu sebelum bisa konfirmasi kehadiran.</div>
          <div className="list">
            {unpaidUnits.map((u, i) => (
              <div className="list-item" key={i}>
                <div className="list-item-title">{u.business_name}</div>
                <span className="badge badge-danger">Kurang Rp{(u.amount_due - u.paid).toLocaleString('id-ID')}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
