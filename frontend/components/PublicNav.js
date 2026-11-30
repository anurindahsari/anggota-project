'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getToken, getRole } from '../lib/api';
import { useBadge } from '../lib/useBadge';

const LINKS = [
  { href: '/', label: 'Beranda' },
  { href: '/galeri', label: 'Galeri' },
  { href: '/faq', label: 'FAQ' },
  { href: '/kontak', label: 'Kontak' },
];

export default function PublicNav() {
  const pathname = usePathname();
  const [loggedIn, setLoggedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const badge = useBadge();

  useEffect(() => {
    setLoggedIn(!!getToken());
    setIsAdmin(getRole() === 'admin');
  }, [pathname]);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  return (
    <div className={`public-nav-shell ${scrolled ? 'is-scrolled' : ''}`}>
    <div className="public-nav">
      <Link href="/" className="public-nav-brand">
        <img src="/logo.png" alt="Hiswana Migas" className="header-mark" />
        <div>
          <div className="header-word" style={{ fontSize: 17, letterSpacing: 0.2, lineHeight: 1.15 }}>HISWANA MIGAS</div>
          <div className="header-sub" style={{ fontSize: 12.5, letterSpacing: 1.9, lineHeight: 1.3 }}>DPC SURABAYA</div>
        </div>
      </Link>

      <div className="public-nav-right">
        <nav className="public-nav-links" aria-label="Menu utama">
          {(loggedIn ? [LINKS[0], { href: '/events', label: 'Acara' }, ...LINKS.slice(1)] : LINKS).map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`public-nav-link ${pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href + '/')) ? 'active' : ''}`}
              aria-current={pathname === link.href ? 'page' : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {isAdmin && (
          <Link href="/admin">
            <button className="btn btn-secondary btn-sm">
              Admin{(badge.pendingPayments + badge.newTickets) > 0 && <span className="nav-count" aria-label={`${badge.pendingPayments} pembayaran dan ${badge.newTickets} pesan baru menunggu`}>{badge.pendingPayments + badge.newTickets}</span>}
            </button>
          </Link>
        )}
        <Link href={loggedIn ? '/dashboard' : '/login'}>
          <button className={`btn btn-primary btn-sm ${loggedIn ? 'hide-mobile' : ''}`}>{loggedIn ? 'Dashboard' : 'Masuk'}{loggedIn && badge.unread > 0 && <span className="nav-count" aria-label={`${badge.unread} notifikasi baru`}>{badge.unread}</span>}</button>
        </Link>
      </div>
    </div>
    </div>
  );
}
