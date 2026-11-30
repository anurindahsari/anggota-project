'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '../lib/api';

export const CATEGORIES = [['pertanyaan', 'Pertanyaan'], ['iuran', 'Iuran dan pembayaran'], ['kendala', 'Kendala di portal'], ['masukan', 'Masukan atau saran'], ['lainnya', 'Lainnya']];
const MAX = 2000;

// Kotak "Tinggalkan pesan": setelah terkirim, isinya berganti jadi ucapan terima kasih dan kode pesan.
export default function ContactBox({ id = 'pesan', defaultCategory = 'pertanyaan' }) {
  const [f, setF] = useState({ name: '', phone: '', businessName: '', category: defaultCategory, message: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  const up = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { setSent(await apiFetch('/tickets', { method: 'POST', body: JSON.stringify(f) })); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  if (sent) {
    return (
      <section id={id} className="cb cb-done" aria-live="polite" tabIndex={-1}>
        <div className="cb-check" aria-hidden="true">✓</div>
        <h2>Terima kasih, pesan Anda sudah kami terima</h2>
        <p>Pesan Anda akan segera ditindaklanjuti oleh sekretariat. Jawabannya kami tulis di web, dan kami kabari lewat WhatsApp ke nomor yang Anda isi.</p>
        <p className="cb-code">Kode pesan: <b>{sent.code}</b></p>
        <div className="adm-actions" style={{ justifyContent: 'center' }}>
          <Link href={`/pesan/${sent.token}`} className="btn btn-primary">Lihat pesan saya</Link>
          <button type="button" className="btn btn-secondary" onClick={() => { setSent(null); setF({ name: '', phone: '', businessName: '', category: defaultCategory, message: '', website: '' }); }}>Kirim pesan lain</button>
        </div>
      </section>
    );
  }

  return (
    <section id={id} className="cb" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Tinggalkan pesan</h2>
      <p className="cb-lead">Ada yang membingungkan, mau bertanya, atau punya masukan? Tulis di sini. Jawabannya kami tulis di web, dan kami kabari lewat WhatsApp.</p>
      <form onSubmit={submit} noValidate>
        <div className="cb-grid">
          <div className="field">
            <label className="label" htmlFor={`${id}-name`}>Nama</label>
            <input id={`${id}-name`} className="input" autoComplete="name" value={f.name} onChange={up('name')} required />
          </div>
          <div className="field">
            <label className="label" htmlFor={`${id}-phone`}>Nomor WhatsApp</label>
            <input id={`${id}-phone`} className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="0812 3456 7890" value={f.phone} onChange={up('phone')} required />
          </div>
        </div>
        <div className="cb-grid">
          <div className="field">
            <label className="label" htmlFor={`${id}-biz`}>Nama badan usaha <span className="text-secondary">(boleh dikosongkan)</span></label>
            <input id={`${id}-biz`} className="input" autoComplete="organization" value={f.businessName} onChange={up('businessName')} />
          </div>
          <div className="field">
            <label className="label" htmlFor={`${id}-cat`}>Jenis pesan</label>
            <select id={`${id}-cat`} className="input" value={f.category} onChange={up('category')}>
              {CATEGORIES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor={`${id}-msg`}>Pesan</label>
          <textarea id={`${id}-msg`} className="input" rows={5} maxLength={MAX} value={f.message} onChange={up('message')} required placeholder="Tulis pertanyaan, kendala, atau masukan Anda selengkap mungkin" />
          <div className="text-secondary" style={{ fontSize: 12.5, marginTop: 4, textAlign: 'right' }}>{f.message.length}/{MAX}</div>
        </div>
        {/* Kolom jebakan untuk bot: manusia tidak melihatnya. */}
        <div className="cb-hp" aria-hidden="true"><label>Situs web<input tabIndex={-1} autoComplete="off" value={f.website} onChange={up('website')} /></label></div>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <button type="submit" className="btn btn-primary btn-full" disabled={busy}>{busy ? 'Mengirim...' : 'Kirim pesan'}</button>
        <p className="text-secondary" style={{ fontSize: 12.5, margin: '10px 0 0' }}>Nomor WhatsApp hanya dipakai untuk memberi tahu bahwa pesan sudah dijawab.</p>
      </form>
    </section>
  );
}
