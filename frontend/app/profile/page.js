'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, setToken, clearToken } from '../../lib/api';
import { formatPhone } from '../../lib/format';
import { useAuthGuard } from '../../lib/useAuthGuard';
import PublicNav from '../../components/PublicNav';

export default function ProfilePage() {
  const ready = useAuthGuard();
  const router = useRouter();
  const noteRef = useRef(null);
  const [owner, setOwner] = useState(null);
  const [fullName, setFullName] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [changingPhone, setChangingPhone] = useState(false);
  const [phonePassword, setPhonePassword] = useState('');
  const [newPhone, setNewPhone] = useState('');

  const [changingPassword, setChangingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    if (!ready) return;
    apiFetch('/owners/me').then((data) => {
      setOwner(data.owner);
      setFullName(data.owner.full_name);
    });
  }, [ready]);

  async function handleSaveName(e) {
    e.preventDefault();
    setError(''); setMessage('');
    try {
      await apiFetch('/owners/me', { method: 'PATCH', body: JSON.stringify({ fullName }) });
      setMessage('Nama tersimpan.'); setOwner((o) => ({ ...o, full_name: fullName }));
    } catch (err) { setError(err.message); }
  }

  async function handleChangePhone(e) {
    e.preventDefault();
    setError(''); setMessage('');
    try {
      await apiFetch('/owners/me/change-phone', {
        method: 'POST',
        body: JSON.stringify({ password: phonePassword, newPhone }),
      });
      setMessage('Nomor WhatsApp berhasil diganti.');
      setChangingPhone(false);
      setPhonePassword('');
      setNewPhone('');
    } catch (err) { setError(err.message); }
  }

  async function handleChangePassword(e) {
    e.preventDefault();
    setError(''); setMessage('');
    if (newPassword !== confirmPassword) {
      return setError('Konfirmasi password baru tidak cocok.');
    }
    try {
      const res = await apiFetch('/owners/me/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res && res.token) setToken(res.token);
      setMessage('Password berhasil diganti.');
      setChangingPassword(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) { setError(err.message); }
  }

  function handleLogout() {
    clearToken();
    router.push('/');
  }

  useEffect(() => {
    if ((message || error) && noteRef.current) noteRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [message, error]);

  if (!ready) return null;
  if (!owner) return (
    <div>
      <PublicNav />
      <div className="page pgx text-muted">Memuat...</div>
    </div>
  );

  return (
    <div>
      <PublicNav />
      <div className="page pgx">
        <h1 className="page-title">Profil saya</h1>
        <p className="page-subtitle">Kelola nama, nomor WhatsApp, dan password akunmu.</p>

        <div aria-live="polite" ref={noteRef}>
          {message && <div className="alert alert-success" role="status">{message}</div>}
          {error && <div className="alert alert-danger" role="alert">{error}</div>}
        </div>

        <div className="card" style={{ marginBottom: 16 }}>
          <form onSubmit={handleSaveName}>
            <h2 className="pf-h">Nama</h2>
            <div className="field" style={{ marginBottom: 14 }}>
              <label className="label" htmlFor="fullName">Nama lengkap</label>
              <input id="fullName" className="input" type="text" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-secondary btn-sm">Simpan nama</button>
          </form>
        </div>

        <div className="card" style={{ marginBottom: 16 }}>
          <h2 className="pf-h">Nomor WhatsApp</h2>
          <p style={{ fontSize: 16, marginBottom: 4 }}><strong>{formatPhone(owner.phone) || 'Belum diisi'}</strong></p>
          <p className="text-secondary" style={{ fontSize: 13.5, marginBottom: 12 }}>
            Nomor ini dipakai untuk masuk dan menerima pemberitahuan. Untuk menggantinya, kamu perlu memasukkan password.
          </p>

          {!changingPhone && (
            <button onClick={() => setChangingPhone(true)} className="btn btn-secondary btn-sm">Ganti nomor</button>
          )}
          {changingPhone && (
            <form onSubmit={handleChangePhone}>
              <div className="field" style={{ marginBottom: 10 }}>
                <label className="label" htmlFor="phonePassword">Password kamu</label>
                <input id="phonePassword" className="input" type="password" autoComplete="current-password" value={phonePassword} onChange={(e) => setPhonePassword(e.target.value)} />
              </div>
              <div className="field" style={{ marginBottom: 14 }}>
                <label className="label" htmlFor="newPhone">Nomor WhatsApp baru</label>
                <input id="newPhone" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="Contoh: 0812 3456 7890" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
              </div>
              <div className="row"><button type="submit" className="btn btn-primary btn-sm">Simpan nomor baru</button><button type="button" className="btn btn-secondary btn-sm" onClick={() => setChangingPhone(false)}>Batal</button></div>
            </form>
          )}
        </div>

        <div className="card">
          <h2 className="pf-h">Password</h2>
          <p className="text-secondary" style={{ fontSize: 13.5, marginBottom: 12 }}>
            Ganti password secara berkala supaya akunmu tetap aman. Minimal 6 karakter.
          </p>

          {!changingPassword && (
            <button onClick={() => setChangingPassword(true)} className="btn btn-secondary btn-sm">Ganti password</button>
          )}
          {changingPassword && (
            <form onSubmit={handleChangePassword}>
              <div className="field" style={{ marginBottom: 10 }}>
                <label className="label" htmlFor="currentPassword">Password lama</label>
                <input id="currentPassword" className="input" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              </div>
              <div className="field" style={{ marginBottom: 10 }}>
                <label className="label" htmlFor="newPassword">Password baru</label>
                <input id="newPassword" className="input" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <div className="field" style={{ marginBottom: 14 }}>
                <label className="label" htmlFor="confirmPassword">Ulangi password baru</label>
                <input id="confirmPassword" className="input" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </div>
              <div className="row"><button type="submit" className="btn btn-primary btn-sm">Simpan password baru</button><button type="button" className="btn btn-secondary btn-sm" onClick={() => setChangingPassword(false)}>Batal</button></div>
            </form>
          )}
        </div>

        <button type="button" onClick={handleLogout} className="btn btn-secondary btn-full" style={{ marginTop: 24 }}>Keluar dari akun</button>
      </div>
    </div>
  );
}
