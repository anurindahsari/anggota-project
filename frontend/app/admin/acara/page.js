'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch, getToken } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';

function UploadNotulensi({ event, onDone }) {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleUpload() {
    if (!file) return setError('Pilih file dulu.');
    setUploading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/uploads-api/proof`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${getToken()}` },
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload gagal.');

      await apiFetch(`/events/${event.id}/notulensi`, {
        method: 'PATCH',
        body: JSON.stringify({ notulensiUrl: data.url }),
      });
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div style={{ marginTop: 8 }}>
      <input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files[0])} style={{ marginBottom: 8 }} />
      {error && <div className="alert alert-danger" style={{ marginBottom: 8 }}>{error}</div>}
      <button disabled={uploading} onClick={handleUpload} className="btn btn-primary btn-sm">
        {uploading ? 'Mengunggah...' : (event.notulensi_url ? 'Ganti notulensi' : 'Upload notulensi')}
      </button>
    </div>
  );
}

export default function KelolaAcaraPage() {
  const ready = useAuthGuard();
  const [events, setEvents] = useState(null);
  const [uploadingFor, setUploadingFor] = useState(null);

  async function load() {
    const [up, past] = await Promise.all([apiFetch('/events/upcoming'), apiFetch('/events/past')]);
    setEvents([...up.events, ...past.events]);
  }

  useEffect(() => {
    if (!ready) return;
    load();
  }, [ready]);

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="text-secondary" style={{ fontSize: 13.5, fontWeight: 500 }}>
          ← Kembali ke Dashboard Admin
        </Link>
      </div>
      <div className="page-wide">
        <h1 className="page-title">Kelola acara</h1>
        <p className="page-subtitle">Upload notulensi untuk tiap acara.</p>

        {!events && <div className="text-muted">Memuat...</div>}

        <div className="stack">
          {events && events.map((e) => (
            <div className="card" key={e.id}>
              <div style={{ fontWeight: 600, marginBottom: 2 }}>{e.title}</div>
              <div className="text-secondary" style={{ fontSize: 13, marginBottom: 8 }}>
                {new Date(e.event_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                {e.notulensi_url && ' · Notulensi sudah ada'}
              </div>
              {uploadingFor === e.id ? (
                <UploadNotulensi event={e} onDone={() => { setUploadingFor(null); load(); }} />
              ) : (
                <button onClick={() => setUploadingFor(e.id)} className="btn btn-secondary btn-sm">
                  {e.notulensi_url ? 'Ganti notulensi' : 'Upload notulensi'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
