'use client';

import Link from 'next/link';

export default function Error({ error, reset }) {
  return (
    <div className="hx pgx">
      <main className="kt-wrap nf-wrap" role="alert">
        <p className="nf-code" aria-hidden="true">Oops</p>
        <h1>Halaman ini belum bisa dibuka</h1>
        <p>Ada gangguan sementara, bukan kesalahanmu. Data kamu aman. Coba muat ulang; kalau masih sama, hubungi sekretariat.</p>
        <div className="nf-actions">
          <button type="button" className="btn btn-primary" onClick={() => reset()}>Coba lagi</button>
          <Link href="/" className="btn btn-secondary">Ke beranda</Link>
          <Link href="/kontak" className="btn btn-secondary">Hubungi sekretariat</Link>
        </div>
      </main>
    </div>
  );
}
