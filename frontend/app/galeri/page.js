'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch, getRole } from '../../lib/api';
import PublicNav from '../../components/PublicNav';

function fmt(d) {
  try { return new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; }
}

export default function GaleriPage() {
  const [posts, setPosts] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const admin = getRole() === 'admin';
    setIsAdmin(admin);
    const load = admin
      ? apiFetch('/gallery/admin/all').catch(() => apiFetch('/gallery'))
      : apiFetch('/gallery');
    load.then((data) => setPosts(data.posts)).catch(() => setPosts([]));
  }, []);

  async function toggle(p) {
    setBusyId(p.id);
    try {
      await apiFetch(`/gallery/${p.id}/visibility`, { method: 'PATCH', body: JSON.stringify({ isPublic: !p.is_public }) });
      setPosts((list) => list.map((x) => (x.id === p.id ? { ...x, is_public: !p.is_public } : x)));
    } catch (e) {
      alert(e.message || 'Gagal mengubah.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="hx">
      <PublicNav />
      <div className="page-wide" style={{ paddingTop: 24 }}>
        <div className="hx-gallery-head">
          <div>
            <h1 className="page-title">Galeri</h1>
            <p className="page-subtitle">Dokumentasi kegiatan Hiswana Migas DPC Surabaya.</p>
          </div>
          {isAdmin && <Link href="/galeri/tambah"><button className="btn btn-primary btn-sm">Tambah</button></Link>}
        </div>

        {!posts && <div className="text-muted">Memuat...</div>}
        {posts && posts.length === 0 && <div className="text-muted">Belum ada dokumentasi.</div>}

        <div className="gl-grid">
          {posts && posts.map((p) => (
            <div className="gl-card" key={p.id}>
              <Link href={`/galeri/${p.id}`} className="gl-link">
                {p.cover_image_url ? <img src={p.cover_image_url} alt={p.title} loading="lazy" /> : <div className="gl-empty" />}
                <div className="gl-body">
                  <div className="gl-title">{p.title}</div>
                  {p.event_date && <div className="gl-date">{fmt(p.event_date)}</div>}
                </div>
              </Link>
              {isAdmin && (
                <div className="gl-admin">
                  <span className={'badge ' + (p.is_public ? 'badge-success' : 'badge-pending')}>{p.is_public ? 'Publik' : 'Privat'}</span>
                  <button className="btn btn-secondary btn-sm" disabled={busyId === p.id} onClick={() => toggle(p)}>
                    {p.is_public ? 'Jadikan privat' : 'Jadikan publik'}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
