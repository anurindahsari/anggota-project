'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '../../lib/api';
import { useAuthGuard } from '../../lib/useAuthGuard';
import PublicNav from '../../components/PublicNav';

function isNotulensiBaru(uploadedAt) {
  if (!uploadedAt) return false;
  const days = (Date.now() - new Date(uploadedAt).getTime()) / (1000 * 60 * 60 * 24);
  return days <= 7;
}

function EventCard({ e }) {
  return (
    <Link href={`/events/${e.id}`}>
      <div className="card">
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>{e.title}</div>
            <div className="text-secondary" style={{ fontSize: 13.5 }}>
              {new Date(e.event_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
              {e.location ? ` · ${e.location}` : ''}
            </div>
          </div>
          {e.notulensi_url && isNotulensiBaru(e.notulensi_uploaded_at) && (
            <span className="badge badge-success">Notulensi Baru</span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default function EventsListPage() {
  const ready = useAuthGuard();
  const [upcoming, setUpcoming] = useState(null);
  const [past, setPast] = useState(null);

  useEffect(() => {
    if (!ready) return;
    apiFetch('/events/upcoming').then((data) => setUpcoming(data.events));
    apiFetch('/events/past').then((data) => setPast(data.events));
  }, [ready]);

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div className="page" style={{ paddingTop: 8 }}>
        <h1 className="page-title">Acara</h1>
        <p className="page-subtitle">Agenda DPC Surabaya, akan datang dan yang sudah lewat.</p>

        <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12, marginTop: 8 }}>Akan datang</h2>
        {!upcoming && <div className="text-muted">Memuat...</div>}
        {upcoming && upcoming.length === 0 && <div className="text-muted">Belum ada acara terjadwal.</div>}
        <div className="stack" style={{ marginBottom: 28 }}>
          {upcoming && upcoming.map((e) => <EventCard e={e} key={e.id} />)}
        </div>

        <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Sudah lewat</h2>
        {!past && <div className="text-muted">Memuat...</div>}
        {past && past.length === 0 && <div className="text-muted">Belum ada acara sebelumnya.</div>}
        <div className="stack">
          {past && past.map((e) => <EventCard e={e} key={e.id} />)}
        </div>
      </div>
    </div>
  );
}
