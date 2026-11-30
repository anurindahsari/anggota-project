'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getToken } from '../lib/api';
import { useBadge } from '../lib/useBadge';

// Bilah navigasi bawah untuk ponsel (tampil hanya di layar <= 768px, lihat .bottom-nav).
// Isinya 4 tujuan saja, mengikuti pedoman Material (3-5 tujuan) supaya mudah dijangkau ibu jari.
const MEMBER_ITEMS = [
  { href: '/dashboard', label: 'Iuran', match: ['/dashboard', '/unit', '/pay'] },
  { href: '/events', label: 'Acara', match: ['/events'] },
  { href: '/galeri', label: 'Galeri', match: ['/galeri'] },
  { href: '/profile', label: 'Profil', match: ['/profile'] },
];

const PUBLIC_ITEMS = [
  { href: '/', label: 'Beranda', match: [] },
  { href: '/galeri', label: 'Galeri', match: ['/galeri'] },
  { href: '/faq', label: 'FAQ', match: ['/faq'] },
  { href: '/kontak', label: 'Kontak', match: ['/kontak'] },
];

const HIDDEN_ON = ['/login', '/admin', '/checkin', '/pay', '/e/'];

function Icon({ name }) {
  const c = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  switch (name) {
    case 'Iuran': return (<svg {...c}><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10h18" /><path d="M7 15h3" /></svg>);
    case 'Acara': return (<svg {...c}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M8 3v4M16 3v4M3.5 10h17" /></svg>);
    case 'Galeri': return (<svg {...c}><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4" /></svg>);
    case 'Profil': return (<svg {...c}><circle cx="12" cy="8.5" r="3.6" /><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4" /></svg>);
    case 'Beranda': return (<svg {...c}><path d="M4 11l8-6.5 8 6.5" /><path d="M6 10v9h12v-9" /><path d="M10 19v-5h4v5" /></svg>);
    case 'FAQ': return (<svg {...c}><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.6a2.5 2.5 0 114 2c-.9.6-1.6 1.1-1.6 2.2" /><path d="M12 17h.01" /></svg>);
    default: return (<svg {...c}><path d="M5 5h4l1.6 4-2 1.3a10 10 0 005.1 5.1l1.3-2 4 1.6v4a2 2 0 01-2 2A15 15 0 013 7a2 2 0 012-2z" /></svg>);
  }
}

export default function BottomNav() {
  const pathname = usePathname();
  const [loggedIn, setLoggedIn] = useState(false);
  const badge = useBadge();

  useEffect(() => {
    setLoggedIn(!!getToken());
  }, [pathname]);

  if (HIDDEN_ON.some((p) => pathname === p || pathname.startsWith(p.endsWith('/') ? p : p + '/') || pathname === p.replace(/\/$/, ''))) return null;

  const items = loggedIn ? MEMBER_ITEMS : PUBLIC_ITEMS;

  return (
    <nav className="bottom-nav" aria-label="Navigasi utama">
      {items.map((item) => {
        const active = item.href === '/'
          ? pathname === '/'
          : item.match.some((m) => pathname === m || pathname.startsWith(m + '/'));
        return (
          <Link key={item.href} href={item.href} className={`bottom-nav-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
            <span className="bottom-nav-icon">
              <Icon name={item.label} />
              {loggedIn && item.label === 'Iuran' && badge.unread > 0 && <i className="bottom-nav-dot" aria-label={`${badge.unread} notifikasi baru`} />}
            </span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
