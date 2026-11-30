'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { apiFetch, getToken } from './api';

// Angka kecil untuk menu: notifikasi yang belum dibaca, dan (khusus admin/bendahara)
// jumlah bukti transfer yang menunggu verifikasi. Diperbarui tiap pindah halaman dan saat tab
// kembali dibuka. Kegagalan (belum login, sesi habis, server mati) cukup diam: badge tidak tampil.
export function useBadge() {
  const pathname = usePathname();
  const [badge, setBadge] = useState({ unread: 0, pendingPayments: 0, newTickets: 0 });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!getToken()) {
        if (!cancelled) setBadge({ unread: 0, pendingPayments: 0, newTickets: 0 });
        return;
      }
      try {
        const data = await apiFetch('/notifications/badge');
        if (!cancelled) setBadge({ unread: data.unread || 0, pendingPayments: data.pendingPayments || 0, newTickets: data.newTickets || 0 });
      } catch {
        /* diam */
      }
    }
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [pathname]);

  return badge;
}
