'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch, apiUpload, openNotulensi } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';
import FilePicker from '../../../components/FilePicker';

const fmt = (d) => new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

function UploadNotulensi({ event, onDone, onCancel }) {
  const [file, setFile] = useState(null);
  const [isPublic, setIsPublic] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleUpload() {
    if (!file) return setError('Pilih file dulu.');
    if (file.size > 10 * 1024 * 1024) return setError('Ukuran file maksimal 10 MB.');
    setUploading(true);
    setError('');
    try {
      const data = await apiUpload('/uploads-api/notulensi', file);
      await apiFetch(`/events/${event.id}/notulensi`, {
        method: 'PATCH',
        body: JSON.stringify({ notulensiUrl: data.url, isPublic }),
      });
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="adm-notulensi-form">
      <div className="field" style={{ marginBottom: 10 }}>
        <label className="label" htmlFor={`nt-${event.id}`}>File notulensi (PDF, Word, atau gambar, maks. 10 MB)</label>
        <FilePicker id={`nt-${event.id}`} accept="application/pdf,.docx,image/jpeg,image/png,image/webp" onChange={(e) => setFile(e.target.files[0] || null)} names={file ? [file.name] : []} />
      </div>
      <label className="gl-check">
        <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
        <span>Tampilkan ke publik (tanpa login). Kalau tidak dicentang, hanya anggota yang login yang bisa membuka.</span>
      </label>
      {error && <div className="alert alert-danger" role="alert" style={{ marginTop: 10 }}>{error}</div>}
      <div className="adm-actions" style={{ marginTop: 10 }}>
        <button disabled={uploading || !file} onClick={handleUpload} className="btn btn-primary btn-sm">
          {uploading ? 'Mengunggah...' : (event.notulensi_url ? 'Ganti notulensi' : 'Unggah notulensi')}
        </button>
        <button disabled={uploading} onClick={onCancel} className="btn btn-secondary btn-sm">Batal</button>
      </div>
    </div>
  );
}

export default function KelolaAcaraPage() {
  const ready = useAuthGuard();
  const [events, setEvents] = useState(null);
  const [uploadingFor, setUploadingFor] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    try {
      const [up, past] = await Promise.all([apiFetch('/events/upcoming'), apiFetch('/events/past')]);
      setEvents([...up.events, ...past.events]);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    if (!ready) return;
    load();
  }, [ready]);

  async function toggleVisibility(e) {
    setBusyId(e.id);
    setError('');
    try {
      await apiFetch(`/events/${e.id}/notulensi`, { method: 'PATCH', body: JSON.stringify({ isPublic: !e.notulensi_is_public }) });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function view(e) {
    setError('');
    try { await openNotulensi(e.id); } catch (err) { setError(err.message); }
  }

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page-wide pgx">
        <h1 className="page-title">Kelola acara</h1>
        <p className="page-subtitle">
          Unggah notulensi tiap acara dan pilih siapa yang boleh membacanya: <strong>Publik</strong> (semua orang, tanpa login)
          atau <strong>Hanya anggota</strong> (harus login).
        </p>

        <div style={{ marginBottom: 16 }}><Link href="/admin/acara/tambah" className="btn btn-primary btn-sm">+ Buat acara baru</Link></div>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {!events && !error && <div className="text-muted">Memuat...</div>}
        {events && events.length === 0 && <div className="card text-secondary"><b style={{ color: 'var(--text-primary)' }}>Belum ada acara.</b><br />Buat acara pertama lewat tombol di atas.</div>}

        <div className="stack">
          {events && events.map((e) => (
            <div className="card" key={e.id}>
              <div className="row-between" style={{ alignItems: 'flex-start', gap: 12, marginBottom: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, marginBottom: 2 }}>{e.title}</div>
                  <div className="text-secondary" style={{ fontSize: 13 }}>{fmt(e.event_date)}{e.location ? ` · ${e.location}` : ''}</div>
                </div>
                {e.notulensi_url ? (
                  <span className={`badge ${e.notulensi_is_public ? 'badge-success' : 'badge-pending'}`}>
                    {e.notulensi_is_public ? 'Publik' : 'Hanya anggota'}
                  </span>
                ) : (
                  <span className="badge" style={{ background: 'var(--bg)', color: 'var(--text-muted)', border: '1px solid var(--border)' }}>Belum ada notulensi</span>
                )}
              </div>

              {uploadingFor === e.id ? (
                <UploadNotulensi event={e} onDone={() => { setUploadingFor(null); load(); }} onCancel={() => setUploadingFor(null)} />
              ) : (
                <div className="adm-actions">
                  <Link href={`/admin/acara/${e.id}`} className="btn btn-primary btn-sm">Peserta dan kehadiran</Link>
                  <button onClick={() => setUploadingFor(e.id)} className="btn btn-secondary btn-sm">
                    {e.notulensi_url ? 'Ganti notulensi' : 'Unggah notulensi'}
                  </button>
                  {e.notulensi_url && (
                    <>
                      <button onClick={() => view(e)} className="btn btn-secondary btn-sm">Lihat</button>
                      <button disabled={busyId === e.id} onClick={() => toggleVisibility(e)} className="btn btn-secondary btn-sm">
                        {busyId === e.id ? 'Memproses...' : (e.notulensi_is_public ? 'Jadikan hanya anggota' : 'Jadikan publik')}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
