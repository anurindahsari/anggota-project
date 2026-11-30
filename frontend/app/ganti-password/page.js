'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, setToken, getRole } from '../../lib/api';
import { useAuthGuard } from '../../lib/useAuthGuard';
import PublicNav from '../../components/PublicNav';

export default function GantiPasswordPage() {
  const ready = useAuthGuard();
  const router = useRouter();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!current || !next) return setError('Semua kolom wajib diisi.');
    if (next.length < 6) return setError('Password baru minimal 6 karakter.');
    if (next !== confirm) return setError('Ketik ulang password baru dengan sama persis.');
    setLoading(true);
    try {
      const res = await apiFetch('/owners/me/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
      });
      if (res.token) setToken(res.token);
      router.push(getRole() === 'admin' ? '/admin' : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (!ready) return null;
  return (
    <div>
      <PublicNav />
      <div className="page pgx">
        <h1 className="page-title">Buat password baru</h1>
        <p className="page-subtitle">Demi keamanan akun, ganti password sementara dengan password pilihanmu sendiri. Setelah ini kamu bisa memakai portal seperti biasa.</p>
        <form onSubmit={submit}>
          <div className="field">
            <label className="label" htmlFor="cur">Password sementara</label>
            <input id="cur" className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="new">Password baru (minimal 6 karakter)</label>
            <input id="new" className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="conf">Ketik ulang password baru</label>
            <input id="conf" className="input" type={show ? 'text' : 'password'} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> <span>Tampilkan password</span></label>
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
          <button disabled={loading} className="btn btn-primary btn-full" type="submit">{loading ? 'Menyimpan...' : 'Simpan password baru'}</button>
        </form>
      </div>
    </div>
  );
}
