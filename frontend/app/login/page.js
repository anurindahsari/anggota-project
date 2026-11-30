'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiFetch, setToken, getToken } from '../../lib/api';
import PublicNav from '../../components/PublicNav';

const POINTS = [
  'Lihat status iuran semua badan usaha kamu',
  'Bayar lewat transfer dan unggah bukti',
  'Konfirmasi hadir dan ambil QR kehadiran acara',
];

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (getToken()) router.replace('/dashboard');
  }, [router]);

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    if (!phone.trim()) return setError('Nomor WhatsApp belum diisi.');
    if (!password.trim()) return setError('Password belum diisi.');
    setLoading(true);
    try {
      const data = await apiFetch('/auth/login', { method: 'POST', body: JSON.stringify({ phone, password }) });
      setToken(data.token);
      router.push(data.owner && data.owner.mustChangePassword ? '/ganti-password' : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="hx">
      <PublicNav />
      <main className="lg-wrap">
        <aside className="lg-side" aria-hidden="false">
          <div className="hx-mesh" aria-hidden="true"><i /><i /><i /></div>
          <div className="lg-side-inner">
            <span className="home-eyebrow">Layanan anggota</span>
            <h1 className="hx-h1 lg-h1"><span>Selamat datang</span><span className="hx-h1-grad">kembali.</span></h1>
            <ul className="lg-points">
              {POINTS.map((p) => (<li key={p}><span aria-hidden="true">✓</span>{p}</li>))}
            </ul>
          </div>
        </aside>

        <section className="lg-form-wrap" aria-labelledby="lg-title">
          <form onSubmit={handleLogin} className="lg-card" noValidate>
            <h2 id="lg-title" className="lg-title">Masuk akun</h2>
            <p className="lg-sub">Pakai nomor WhatsApp yang terdaftar di sekretariat.</p>

            <div className="field">
              <label className="label" htmlFor="phone">Nomor WhatsApp</label>
              <input id="phone" className="input" type="tel" inputMode="tel" autoComplete="username" placeholder="Contoh: 0812 3456 7890"
                value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!error && !phone.trim()} />
            </div>
            <div className="field">
              <label className="label" htmlFor="password">Password</label>
              <div className="lg-pw">
                <input id="password" className="input" type={show ? 'text' : 'password'} autoComplete="current-password"
                  value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error && !password.trim()} />
                <button type="button" className="lg-eye" onClick={() => setShow((v) => !v)} aria-pressed={show}>{show ? 'Sembunyikan' : 'Tampilkan'}</button>
              </div>
            </div>

            {error && <div className="alert alert-danger" role="alert">{error}</div>}
            <button disabled={loading} className="btn btn-primary btn-lg btn-full" type="submit">{loading ? 'Memproses...' : 'Masuk'}</button>

            <p className="lg-help">Belum punya akun atau lupa password? <Link href="/kontak#pesan">Tinggalkan pesan untuk sekretariat</Link>. Lihat juga <Link href="/faq">FAQ</Link>.</p>
          </form>
        </section>
      </main>
    </div>
  );
}
