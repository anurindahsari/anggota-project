'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '../../lib/api';
import { useAuthGuard } from '../../lib/useAuthGuard';
import PublicNav from '../../components/PublicNav';
import PageHero from '../../components/PageHero';
import { useReveal } from '../../lib/useReveal';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MEI', 'JUN', 'JUL', 'AGU', 'SEP', 'OKT', 'NOV', 'DES'];

function EventCard({ e }) {
  const d = new Date(e.event_date);
  return (
    <Link href={`/events/${e.id}`} className="ev-card hx-reveal">
      <div className="ev-date" aria-hidden="true"><b>{d.getDate()}</b><span>{MONTHS[d.getMonth()]}</span></div>
      <div className="ev-body">
        <div className="ev-title">{e.title}</div>
        <div className="ev-meta">
          {d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          {e.location ? ` · ${e.location}` : ''}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
          {e.registered && <span className="pill ok">Sudah terdaftar</span>}
          {e.notulensi_url && !e.notulensi_read && <span className="pill warn">Notulensi belum dibaca</span>}
        </div>
      </div>
      <span className="ev-go" aria-hidden="true">→</span>
    </Link>
  );
}

function Skeleton() {
  return (<div className="stack" aria-busy="true" aria-label="Memuat acara">{[0, 1, 2].map((i) => (<div key={i} className="ev-card"><div className="sk sk-date" /><div className="ev-body"><div className="sk sk-line" /><div className="sk sk-line short" /></div></div>))}</div>);
}

export default function EventsListPage() {
  const ready = useAuthGuard();
  const [upcoming, setUpcoming] = useState(null);
  const [past, setPast] = useState(null);
  const [tab, setTab] = useState('upcoming');

  useEffect(() => {
    if (!ready) return;
    apiFetch('/events/upcoming').then((data) => setUpcoming(data.events)).catch(() => setUpcoming([]));
    apiFetch('/events/past').then((data) => setPast(data.events)).catch(() => setPast([]));
  }, [ready]);
  const list = tab === 'upcoming' ? upcoming : past;
  useReveal((list || []).length + tab);

  if (!ready) return null;
  return (
    <div className="hx">
      <PublicNav />
      <PageHero eyebrow="Agenda" line1="Acara" line2="DPC Surabaya." lead="Agenda yang akan datang dan arsip acara sebelumnya." />
      <div className="kt-wrap">
        <div className="seg" role="tablist" aria-label="Jenis acara">
          <button role="tab" aria-selected={tab === 'upcoming'} className={tab === 'upcoming' ? 'on' : ''} onClick={() => setTab('upcoming')}>Akan datang{upcoming ? <i>{upcoming.length}</i> : null}</button>
          <button role="tab" aria-selected={tab === 'past'} className={tab === 'past' ? 'on' : ''} onClick={() => setTab('past')}>Sudah lewat{past ? <i>{past.length}</i> : null}</button>
        </div>
        <div role="tabpanel" style={{ marginTop: 16 }}>
          {!list && <Skeleton />}
          {list && list.length === 0 && (
            <div className="pd-empty"><b>{tab === 'upcoming' ? 'Belum ada acara terjadwal.' : 'Belum ada acara sebelumnya.'}</b><span>{tab === 'upcoming' ? 'Agenda baru akan muncul di sini.' : 'Arsip acara akan muncul di sini.'}</span></div>
          )}
          <div className="stack">{list && list.map((e) => <EventCard e={e} key={e.id} />)}</div>
        </div>
      </div>
    </div>
  );
}
