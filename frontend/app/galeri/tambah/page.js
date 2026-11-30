'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';
import FilePicker from '../../../components/FilePicker';

export default function TambahGaleriPage() {
  const ready = useAuthGuard();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [caption, setKeterangan] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [files, setFiles] = useState([]);
  const [isPublic, setIsPublic] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (files.length === 0) return setError('Pilih minimal satu foto.');
    setUploading(true);
    try {
      const imageUrls = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/uploads-api/proof`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${getToken()}` },
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Unggah foto gagal.');
        imageUrls.push(data.url);
      }

      await apiFetch('/gallery', {
        method: 'POST',
        body: JSON.stringify({ title, caption, eventDate: eventDate || null, imageUrls, isPublic }),
      });

      router.push('/galeri');
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page pgx">
        <h1 className="page-title">Tambah postingan Galeri</h1>
        <p className="page-subtitle">Unggah foto dan cerita singkat kegiatan. Postingan tampil di menu Galeri.</p>

        <form onSubmit={handleSubmit}>
          <div className="field" style={{ marginBottom: 14 }}>
            <label className="label" htmlFor="title">Judul</label>
            <input id="title" className="input" type="text" placeholder="Contoh: Halal Bihalal 2026" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className="field" style={{ marginBottom: 14 }}>
            <label className="label" htmlFor="eventDate">Tanggal kegiatan</label>
            <input id="eventDate" className="input" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
          </div>
          <div className="field" style={{ marginBottom: 14 }}>
            <label className="label" htmlFor="caption">Keterangan</label>
            <textarea id="caption" className="input" rows={4} value={caption} onChange={(e) => setKeterangan(e.target.value)} />
          </div>
          <div className="field" style={{ marginBottom: 14 }}>
            <label className="label" htmlFor="files">Foto (bisa pilih beberapa sekaligus)</label>
            <FilePicker id="files" accept="image/*" multiple names={files.map((f) => f.name)} onChange={(e) => setFiles(Array.from(e.target.files))} />

          </div>
          <label className="check">
            <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
            <span><b>Tampilkan di situs</b><br /><small className="text-secondary">Kalau tidak dicentang, postingan tersimpan tetapi tidak tampil di Galeri.</small></span>
          </label>
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          <button disabled={uploading} className="btn btn-primary btn-full" type="submit">
            {uploading ? 'Mengunggah...' : 'Simpan postingan'}
          </button>
        </form>
      </div>
    </div>
  );
}
