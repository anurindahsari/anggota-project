'use client';

import { useEffect, useState } from 'react';
import { apiFetch, notulensiFileUrl } from '../../lib/api';
import PublicNav from '../../components/PublicNav';

const fmt = (d) => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

export default function NotulensiPublikPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch('/events/notulensi/public')
      .then((d) => setItems(d.notulensi || []))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div>
      <PublicNav />
      <div className="page" style={{ paddingTop: 8 }}>
        <h1 className="page-title">Notulensi</h1>
        <p className="page-subtitle">Catatan hasil rapat dan kegiatan DPC Surabaya yang dibuka untuk umum.</p>

        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {!items && !error && <div className="text-muted">Memuat...</div>}
        {items && items.length === 0 && <div className="card text-muted">Belum ada notulensi yang dipublikasikan.</div>}

        <div className="stack">
          {items && items.map((n) => (
            <div className="card" key={n.id}>
              <div className="row-between" style={{ alignItems: 'center', gap: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, marginBottom: 2 }}>{n.title}</div>
                  <div className="text-secondary" style={{ fontSize: 13.5 }}>{fmt(n.event_date)}{n.location ? ` · ${n.location}` : ''}</div>
                </div>
                <a href={notulensiFileUrl(n.id)} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">Buka</a>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
