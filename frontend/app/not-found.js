import Link from 'next/link';
import PublicNav from '../components/PublicNav';

export const metadata = { title: 'Halaman tidak ditemukan | Hiswana Migas DPC Surabaya' };

export default function NotFound() {
  return (
    <div className="hx pgx">
      <PublicNav />
      <main className="kt-wrap nf-wrap">
        <p className="nf-code" aria-hidden="true">404</p>
        <h1>Halaman tidak ditemukan</h1>
        <p>Alamat yang kamu buka mungkin salah ketik atau sudah dipindahkan. Coba salah satu jalan pintas ini.</p>
        <div className="nf-actions">
          <Link href="/" className="btn btn-primary">Ke beranda</Link>
          <Link href="/dashboard" className="btn btn-secondary">Iuran saya</Link>
          <Link href="/faq" className="btn btn-secondary">Baca FAQ</Link>
        </div>
      </main>
    </div>
  );
}
