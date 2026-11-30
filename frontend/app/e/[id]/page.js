'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { apiFetch, getToken } from '../../../lib/api';
import PublicNav from '../../../components/PublicNav';

export default function PublicEventPage() {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [error, setError] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    setLoggedIn(!!getToken());
    apiFetch(`/events/public/${id}`)
      .then((data) => setEvent(data.event))
      .catch((err) => setError(err.message));
  }, [id]);

  const d = event ? new Date(event.event_date) : null;
  const dateText = d ? d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '';
  const timeText = d ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).replace(':', '.') + ' WIB' : '';
  const past = d ? d.getTime() < Date.now() : false;

  return (
    <div>
      <PublicNav />
      <div className="page pgx">
        {error && (
          <div className="card text-center">
            <b>Acara tidak ditemukan.</b>
            <p className="text-secondary" style={{ margin: '6px 0 14px' }}>{error}</p>
            <Link href="/" className="btn btn-primary">Ke beranda</Link>
          </div>
        )}
        {!event && !error && <div className="text-muted">Memuat...</div>}
        {event && (
          <>
            <span className="pill">Undangan acara</span>
            <h1 className="page-title" style={{ marginTop: 10 }}>{event.title}</h1>
            <div className="evd-meta">
              <div className="evd-row"><span className="ico" aria-hidden="true">📅</span><div><b>{dateText}</b><span>Pukul {timeText}</span></div></div>
              {event.location && (
                <div className="evd-row"><span className="ico" aria-hidden="true">📍</span>
                  <div><b>{event.location}</b><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(event.location)}`} target="_blank" rel="noopener noreferrer">Buka di Google Maps</a></div>
                </div>
              )}
            </div>
            {event.description && <p style={{ lineHeight: 1.65, fontSize: 16, color: '#3A4458', marginBottom: 22, whiteSpace: 'pre-wrap' }}>{event.description}</p>}
            {past ? (
              <p className="text-secondary">Acara ini sudah selesai.</p>
            ) : (
              <>
                <Link href={`/events/${event.id}`} className="btn btn-primary btn-full">{loggedIn ? 'Konfirmasi kehadiran' : 'Masuk untuk daftar'}</Link>
                {!loggedIn && <p className="text-secondary" style={{ fontSize: 13.5, marginTop: 10, textAlign: 'center' }}>Pendaftaran khusus anggota. Masuk dengan nomor WhatsApp yang terdaftar.</p>}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
