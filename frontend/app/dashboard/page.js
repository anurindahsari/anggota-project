'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch, clearToken } from '../../lib/api';
import { useAuthGuard } from '../../lib/useAuthGuard';
import PublicNav from '../../components/PublicNav';

export default function DashboardPage() {
  const ready = useAuthGuard();
  const router = useRouter();
  const [units, setUnits] = useState(null);
  const [error, setError] = useState('');
  const [upcomingCount, setUpcomingCount] = useState(0);
  const [notifs, setNotifs] = useState(null);
  const [showAllNotifs, setShowAllNotifs] = useState(false);

  useEffect(() => {
    if (!ready) return;
    apiFetch('/owners/me/summary')
      .then((data) => setUnits(data.units))
      .catch((err) => setError(err.message));
    apiFetch('/events/upcoming')
      .then((data) => setUpcomingCount(data.events.length))
      .catch(() => {});
    apiFetch('/notifications')
      .then(setNotifs)
      .catch(() => {});
  }, [ready]);

  async function markAllRead() {
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' });
      setNotifs((n) => n && ({ unread: 0, notifications: n.notifications.map((x) => ({ ...x, read_at: x.read_at || new Date().toISOString() })) }));
    } catch { /* biarkan: notifikasi tetap tampil */ }
  }

  function markRead(item) {
    if (item.read_at) return;
    apiFetch(`/notifications/${item.id}/read`, { method: 'POST' }).catch(() => {});
    setNotifs((n) => n && ({
      unread: Math.max(n.unread - 1, 0),
      notifications: n.notifications.map((x) => (x.id === item.id ? { ...x, read_at: new Date().toISOString() } : x)),
    }));
  }

  function handleLogout() {
    clearToken();
    router.push('/');
  }

  if (!ready) return null;
  if (error) return (
    <div>
      <PublicNav />
      <div className="page"><div className="alert alert-danger">{error}</div></div>
    </div>
  );
  if (!units) return (
    <div>
      <PublicNav />
      <div className="page text-muted">Memuat...</div>
    </div>
  );

  const totalLunas = units.filter((u) => u.status === 'lunas').length;
  const totalKurang = units.length - totalLunas;

  return (
    <div>
      <PublicNav />
      <div className="page-wide">
        <div className="row-between" style={{ marginBottom: 16 }}>
          <Link href="/events" className="text-secondary" style={{ fontSize: 13.5, fontWeight: 500 }}>
            Event terdekat {upcomingCount > 0 ? `(${upcomingCount})` : ''} →
          </Link>
          <button onClick={handleLogout} className="btn btn-secondary btn-sm">Keluar</button>
        </div>

        <h1 className="page-title">Dashboard</h1>
        <p className="page-subtitle">Status iuran seluruh badan usaha kamu. Klik salah satu untuk lihat detail & ubah data.</p>

        {notifs && notifs.notifications.length > 0 && (
          <section className="notif-panel" aria-label="Notifikasi">
            <div className="row-between" style={{ marginBottom: 8 }}>
              <h2 className="notif-title">
                Notifikasi {notifs.unread > 0 && <span className="notif-count">{notifs.unread} baru</span>}
              </h2>
              {notifs.unread > 0 && (
                <button className="btn btn-secondary btn-sm" onClick={markAllRead}>Tandai semua dibaca</button>
              )}
            </div>
            <ul className="notif-list">
              {(showAllNotifs ? notifs.notifications : notifs.notifications.slice(0, 3)).map((n) => {
                const inner = (
                  <>
                    <span className={`notif-dot ${n.read_at ? 'is-read' : ''}`} aria-hidden="true" />
                    <span className="notif-body">
                      <span className="notif-item-title">{n.title}{!n.read_at && <span className="sr-only"> (belum dibaca)</span>}</span>
                      {n.body && <span className="notif-item-text">{n.body}</span>}
                      <span className="notif-item-time">
                        {new Date(n.created_at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })}
                      </span>
                    </span>
                  </>
                );
                return (
                  <li key={n.id} className={n.read_at ? '' : 'is-unread'}>
                    {n.link ? (
                      <Link href={n.link} className="notif-item" onClick={() => markRead(n)}>{inner}</Link>
                    ) : (
                      <div className="notif-item" onClick={() => markRead(n)}>{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
            {notifs.notifications.length > 3 && (
              <button className="notif-more" onClick={() => setShowAllNotifs((v) => !v)}>
                {showAllNotifs ? 'Tampilkan lebih sedikit' : `Lihat semua (${notifs.notifications.length})`}
              </button>
            )}
          </section>
        )}

        {units.some((u) => u.status !== 'lunas' && u.pendingAmount > 0) && (
          <div className="alert alert-muted" style={{ marginBottom: 16 }}>
            Bukti transfer kamu sudah kami terima dan sedang dicek admin. Status akan berubah jadi Lunas setelah diverifikasi.
          </div>
        )}

        <div className="stat-grid">
          <div className="stat-card">
            <div className="stat-label">Jumlah badan usaha</div>
            <div className="stat-value">{units.length}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Lunas</div>
            <div className="stat-value success">{totalLunas}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Kurang bayar</div>
            <div className="stat-value danger">{totalKurang}</div>
          </div>
        </div>

        <h2 style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>Status per badan usaha</h2>
        <div className="list">
          {units.map((u) => (
            <div className="list-item" key={u.businessUnitId}>
              <Link href={`/unit/${u.businessUnitId}`} style={{ flex: 1, minWidth: 0 }}>
                <div className="list-item-title">{u.businessName}</div>
                <div className="list-item-meta">{u.unitNumber || '-'} · {u.period}</div>
                {u.status !== 'lunas' && u.pendingAmount === 0 && u.rejectedReason && (
                  <div className="list-item-meta" style={{ color: 'var(--danger)' }}>Bukti ditolak: {u.rejectedReason}</div>
                )}
              </Link>
              {u.status === 'lunas' ? (
                <span className="badge badge-success">Lunas</span>
              ) : u.pendingAmount > 0 ? (
                <span className="badge badge-pending">Menunggu verifikasi</span>
              ) : (
                <Link href={`/pay/${u.businessUnitId}?periodId=${u.periodId}&amount=${u.shortfall}&name=${encodeURIComponent(u.businessName)}`}>
                  <button className="btn btn-primary btn-sm">{u.rejectedReason ? 'Kirim ulang' : `Bayar Rp${u.shortfall.toLocaleString('id-ID')}`}</button>
                </Link>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
