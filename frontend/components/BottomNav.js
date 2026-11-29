'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getToken } from '../lib/api';

// Bilah navigasi bawah, hanya tampil di ponsel (lihat .bottom-nav di globals.css)
// dan hanya untuk yang sudah masuk. Letaknya di jangkauan ibu jari.
const ITEMS = [
  { href: '/dashboard', label: 'Iuran', match: ['/dashboard', '/unit', '/pay'] },
  { href: '/events', label: 'Acara', match: ['/events'] },
  { href: '/galeri', label: 'Galeri', match: ['/galeri'] },
  { href: '/profile', label: 'Profil', match: ['/profile'] },
];

function Icon({ name }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  if (name === 'Iuran') return (<svg {...common}><rect x="3" y="6" width="18" height="13" rx="2.5" /><path d="M3 10h18" /><path d="M7 15h3" /></svg>);
  if (name === 'Acara') return (<svg {...common}><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M8 3v4M16 3v4M3.5 10h17" /></svg>);
  if (name === 'Galeri') return (<svg {...common}><rect x="3.5" y="4.5" width="17" height="15" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4" /></svg>);
  return (<svg {...common}><circle cx="12" cy="8.5" r="3.6" /><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4" /></svg>);
}

export default function BottomNav() {
  const pathname = usePathname();
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    setLoggedIn(!!getToken());
  }, [pathname]);

  if (!loggedIn || pathname === '/login' || pathname.startsWith('/admin') || pathname.startsWith('/checkin')) return null;

  return (
    <nav className="bottom-nav" aria-label="Navigasi utama">
      {ITEMS.map((item) => {
        const active = item.match.some((m) => pathname === m || pathname.startsWith(m + '/'));
        return (
          <Link key={item.href} href={item.href} className={`bottom-nav-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
            <Icon name={item.label} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
