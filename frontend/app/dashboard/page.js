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

  const rupiah = (n) => `Rp${Number(n || 0).toLocaleString('id-ID')}`;
  const needPay = units.filter((u) => u.status !== 'lunas' && !(u.pendingAmount > 0));
  const checking = units.filter((u) => u.status !== 'lunas' && u.pendingAmount > 0);
  const done = units.filter((u) => u.status === 'lunas');
  const totalDue = needPay.reduce((a, u) => a + (u.shortfall || 0), 0);
  const rejected = needPay.filter((u) => u.rejectedReason);
  const payHref = (u) => `/pay/${u.businessUnitId}?periodId=${u.periodId}&amount=${u.shortfall}&name=${encodeURIComponent(u.businessName)}`;

  let tone = 'ok', title = 'Semua iuran sudah lunas', text = 'Terima kasih. Saat ini tidak ada yang perlu kamu bayar.';
  if (needPay.length > 0) {
    tone = 'due';
    title = `${rupiah(totalDue)} perlu dibayar`;
    text = needPay.length === 1 ? `Untuk 1 badan usaha: ${needPay[0].businessName}.` : `Untuk ${needPay.length} badan usaha. Pilih yang mau dibayar di bawah.`;
    if (rejected.length) text = `Ada ${rejected.length} bukti transfer yang ditolak admin. Kirim ulang bukti yang benar.`;
  } else if (checking.length > 0) {
    tone = 'wait';
    title = 'Bukti transfer sedang dicek admin';
    text = 'Tidak ada yang perlu kamu lakukan sekarang. Status berubah jadi Lunas setelah admin memverifikasi.';
  }

  function UnitCard({ u, kind }) {
    return (
      <li className={`mb-card mb-${kind}`}>
        <Link href={`/unit/${u.businessUnitId}`} className="mb-card-main">
          <span className="mb-card-name">{u.businessName}</span>
          <span className="mb-card-meta">{u.unitNumber ? `No. SPBU ${u.unitNumber}` : 'Bukan SPBU'} · {u.period}</span>
          {kind === 'due' && u.rejectedReason && <span className="mb-card-reject">Bukti ditolak: {u.rejectedReason}</span>}
        </Link>
        <div className="mb-card-side">
          {kind === 'due' && (
            <>
              <span className="mb-amount">{rupiah(u.shortfall)}</span>
              <Link href={payHref(u)} className="btn btn-primary btn-sm">{u.rejectedReason ? 'Kirim ulang bukti' : 'Bayar'}</Link>
            </>
          )}
          {kind === 'wait' && <span className="mb-tag mb-tag-wait"><span aria-hidden="true">⏳</span> Menunggu verifikasi</span>}
          {kind === 'done' && <span className="mb-tag mb-tag-ok"><span aria-hidden="true">✓</span> Lunas</span>}
        </div>
      </li>
    );
  }

  return (
    <div>
      <PublicNav />
      <div className="page-wide mb-page">
        <div className="mb-top">
          <h1 className="page-title">Iuran saya</h1>
          <button onClick={handleLogout} className="btn btn-secondary btn-sm">Keluar</button>
        </div>

        <section className={`mb-hero mb-hero-${tone}`} aria-live="polite">
          <span className="mb-hero-icon" aria-hidden="true">{tone === 'ok' ? '✓' : tone === 'wait' ? '⏳' : '!'}</span>
          <div className="mb-hero-body">
            <h2 className="mb-hero-title">{title}</h2>
            <p className="mb-hero-text">{text}</p>
          </div>
          {tone === 'due' && (
            needPay.length === 1
              ? <Link href={payHref(needPay[0])} className="btn btn-primary mb-hero-btn">Bayar sekarang</Link>
              : <a href="#perlu-dibayar" className="btn btn-primary mb-hero-btn">Lihat daftar</a>
          )}
        </section>

        <nav className="mb-quick" aria-label="Pintasan">
          <Link href="/events" className="mb-quick-item"><span aria-hidden="true">📅</span> Acara terdekat{upcomingCount > 0 ? ` (${upcomingCount})` : ''}</Link>
          <Link href="/faq" className="mb-quick-item"><span aria-hidden="true">❓</span> FAQ</Link>
          <Link href="/kontak#pesan" className="mb-quick-item"><span aria-hidden="true">💬</span> Tanya atau beri masukan</Link>
        </nav>

        {needPay.length > 0 && (
          <section id="perlu-dibayar" className="mb-section">
            <h2 className="mb-h2">Perlu dibayar <span className="mb-count">{needPay.length}</span></h2>
            <ul className="mb-list">{needPay.map((u) => <UnitCard key={u.businessUnitId} u={u} kind="due" />)}</ul>
          </section>
        )}

        {checking.length > 0 && (
          <section className="mb-section">
            <h2 className="mb-h2">Sedang dicek admin <span className="mb-count">{checking.length}</span></h2>
            <ul className="mb-list">{checking.map((u) => <UnitCard key={u.businessUnitId} u={u} kind="wait" />)}</ul>
          </section>
        )}

        {done.length > 0 && (
          <details className="mb-section mb-details" open={needPay.length + checking.length === 0 || done.length <= 3}>
            <summary className="mb-h2">Sudah lunas <span className="mb-count">{done.length}</span></summary>
            <ul className="mb-list">{done.map((u) => <UnitCard key={u.businessUnitId} u={u} kind="done" />)}</ul>
          </details>
        )}

        {notifs && notifs.notifications.length > 0 && (
          <section className="notif-panel mb-section" aria-label="Notifikasi">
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

      </div>
    </div>
  );
}
