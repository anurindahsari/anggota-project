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
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    apiFetch('/events/upcoming').then((data) => {
      const found = data.events.find((ev) => ev.id === id);
      if (found) return setEvent({ ...found, past: false });
      return apiFetch('/events/past').then((data2) => {
        const f2 = data2.events.find((ev) => ev.id === id);
        setEvent(f2 ? { ...f2, past: true } : null);
      });
    }).catch(() => {}).finally(() => setLoaded(true));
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

  const d = event ? new Date(event.event_date) : null;
  const dateText = d ? d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '';
  const timeText = d ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).replace(':', '.') + ' WIB' : '';
  const mapsUrl = event?.location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}` : null;
  const registered = !!(event?.registered || qrImage);

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/events" className="backlink"><span aria-hidden="true">←</span> Kembali ke Daftar Acara</Link>
      </div>
      <div className="page pgx">
      {loaded && !event && (
        <div className="card text-center">
          <b>Acara tidak ditemukan.</b>
          <p className="text-secondary" style={{ margin: '6px 0 14px' }}>Acara ini mungkin sudah dihapus.</p>
          <Link href="/events" className="btn btn-primary">Lihat daftar acara</Link>
        </div>
      )}
      {!loaded && <div className="text-muted">Memuat...</div>}
      {event && (
        <>
          <h1 className="page-title">{event.title}</h1>
          {event.past && <span className="pill mute">Acara sudah selesai</span>}

          <div className="evd-meta">
            <div className="evd-row">
              <span className="ico" aria-hidden="true">📅</span>
              <div><b>{dateText}</b><span>Pukul {timeText}</span></div>
            </div>
            {event.location && (
              <div className="evd-row">
                <span className="ico" aria-hidden="true">📍</span>
                <div><b>{event.location}</b><a href={mapsUrl} target="_blank" rel="noopener noreferrer">Buka di Google Maps</a></div>
              </div>
            )}
          </div>

          {event.description && <p style={{ fontSize: 16, lineHeight: 1.65, color: '#3A4458', marginBottom: 20, whiteSpace: 'pre-wrap' }}>{event.description}</p>}

          {!event.past && !qrImage && !unpaidUnits && (
            <>
              {!registered && event.requires_paid_membership && (
                <p className="text-secondary" style={{ fontSize: 14, marginBottom: 12 }}>Untuk konfirmasi hadir, semua unit usaha kamu harus sudah lunas iuran.</p>
              )}
              <button disabled={loading} onClick={handleRegister} className="btn btn-primary btn-full">
                {loading ? 'Memproses...' : registered ? 'Tampilkan QR kehadiran' : 'Konfirmasi hadir'}
              </button>
              {registered && <p className="text-secondary" style={{ fontSize: 13.5, marginTop: 8, textAlign: 'center' }}>Kamu sudah terdaftar di acara ini.</p>}
            </>
          )}

          {error && <div className="alert alert-danger mt-24" role="alert">{error}</div>}

          {qrImage && (
            <div className="card text-center">
              <p className="text-secondary" style={{ marginBottom: 14, fontSize: 14 }}>Kehadiran terkonfirmasi. Tunjukkan QR ini kepada panitia saat tiba di acara.</p>
              <img src={qrImage} alt="QR kehadiran acara" style={{ width: 200, height: 200, borderRadius: 12 }} />
            </div>
          )}

          {unpaidUnits && (
            <div className="mt-24">
              <div className="alert alert-danger" role="alert">Masih ada unit usaha yang belum lunas iuran. Lunasi dulu supaya bisa konfirmasi kehadiran.</div>
              <div className="list">
                {unpaidUnits.map((u, i) => (
                  <div className="list-item" key={i}>
                    <div className="list-item-title">{u.business_name}</div>
                    <span className="badge badge-danger">Kurang Rp{Math.max(0, Math.round(u.amount_due - u.paid)).toLocaleString('id-ID')}</span>
                  </div>
                ))}
              </div>
              <Link href="/dashboard" className="btn btn-primary btn-full" style={{ marginTop: 12 }}>Bayar iuran sekarang</Link>
            </div>
          )}

          {event.past && event.registered && !event.feedback_sent && (
            <div className="card mt-24">
              <div className="row-between" style={{ gap: 12, alignItems: 'center' }}>
                <div><div style={{ fontWeight: 600 }}>Bagaimana acaranya?</div><div className="text-secondary" style={{ fontSize: 13.5 }}>Masukanmu membantu acara berikutnya.</div></div>
                <Link href={`/events/${id}/feedback`} className="btn btn-secondary btn-sm">Beri masukan</Link>
              </div>
            </div>
          )}
          {event.past && event.feedback_sent && <p className="text-secondary" style={{ fontSize: 14, marginTop: 16 }}>Terima kasih, masukanmu sudah kami terima.</p>}

          {event.notulensi_url && (
            <div className="card mt-24">
              <div className="row-between" style={{ gap: 12, alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 600, marginBottom: 2 }}>Notulensi</div>
                  <div className="text-secondary" style={{ fontSize: 13.5 }}>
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
        </>
      )}
      </div>
    </div>
  );
}
