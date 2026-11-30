'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '../lib/api';

export const CATEGORIES = [['pertanyaan', 'Pertanyaan'], ['iuran', 'Iuran dan pembayaran'], ['kendala', 'Kendala di situs'], ['masukan', 'Masukan atau saran'], ['lainnya', 'Lainnya']];
const HINT = {
  pertanyaan: 'Tulis pertanyaan Anda selengkap mungkin.',
  iuran: 'Sebutkan unit usaha dan bulan iuran yang dimaksud.',
  kendala: 'Ceritakan apa yang terjadi dan di halaman mana.',
  masukan: 'Tulis masukan atau saran Anda.',
  lainnya: 'Tulis pesan Anda.',
};
const MAX = 2000;
const DRAFT = 'pesan-draft';
const EMPTY = { name: '', phone: '', businessName: '', category: 'pertanyaan', message: '', website: '' };

// Pesan kesalahan per kolom. Diperiksa saat tombol kirim ditekan, bukan di setiap ketikan.
function validate(f) {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'Isi nama Anda.';
  if (f.phone.replace(/\D/g, '').length < 10) e.phone = 'Nomor WhatsApp belum lengkap. Contoh: 0812 3456 7890.';
  if (f.businessName.trim().length < 2) e.businessName = 'Isi nama badan usaha Anda.';
  if (f.message.trim().length < 10) e.message = 'Tulis pesan minimal 10 huruf supaya kami paham maksudnya.';
  return e;
}

// Kotak "Tinggalkan pesan". Setelah terkirim, isinya berganti jadi ucapan terima kasih, kode pesan, dan langkah berikutnya.
export default function ContactBox({ id = 'pesan', defaultCategory = 'pertanyaan' }) {
  const [f, setF] = useState({ ...EMPTY, category: defaultCategory });
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  const doneRef = useRef(null);
  const up = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, [k]: v })); if (errs[k]) setErrs((x) => ({ ...x, [k]: undefined })); };

  // Draf tersimpan selama tab terbuka, jadi tulisan tidak hilang kalau gagal kirim atau pindah halaman.
  useEffect(() => { try { const d = JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); if (d) setF((x) => ({ ...x, ...d, website: '' })); } catch { /* abaikan */ } }, []);
  useEffect(() => { try { sessionStorage.setItem(DRAFT, JSON.stringify({ ...f, website: '' })); } catch { /* abaikan */ } }, [f]);
  useEffect(() => { if (sent) doneRef.current?.focus(); }, [sent]);

  async function submit(e) {
    e.preventDefault();
    const v = validate(f);
    setErrs(v); setError('');
    const first = Object.keys(v)[0];
    if (first) { document.getElementById(`${id}-${first}`)?.focus(); return; }
    setBusy(true);
    try {
      setSent(await apiFetch('/tickets', { method: 'POST', body: JSON.stringify(f) }));
      try { sessionStorage.removeItem(DRAFT); } catch { /* abaikan */ }
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  if (sent) {
    return (
      <section id={id} className="cb cb-done" aria-labelledby={`${id}-done`}>
        <div className="cb-check" aria-hidden="true">✓</div>
        <h2 id={`${id}-done`} ref={doneRef} tabIndex={-1} role="status">Terima kasih, pesan Anda sudah kami terima</h2>
        <p className="cb-code">Kode pesan: <b>{sent.code}</b></p>
        <div className="cb-next">
          <h3>Selanjutnya</h3>
          <ol>
            <li>Sekretariat membaca pesan Anda dan menjawabnya di web. Kami berusaha menjawab dalam 1 hari kerja.</li>
            <li>Begitu ada jawaban, kami kabari lewat WhatsApp ke nomor yang Anda isi.</li>
            <li>Jawabannya Anda baca di halaman pesan. Simpan tautannya.</li>
          </ol>
        </div>
        <div className="adm-actions" style={{ justifyContent: 'center' }}>
          <Link href={`/pesan/${sent.token}`} className="btn btn-primary">Buka halaman pesan saya</Link>
          <button type="button" className="btn btn-secondary" onClick={() => { setSent(null); setF({ ...EMPTY, category: defaultCategory }); setErrs({}); }}>Kirim pesan lain</button>
        </div>
      </section>
    );
  }

  const err = (k) => errs[k] && <div className="cb-err" id={`${id}-${k}-err`}>{errs[k]}</div>;
  const aria = (k, extra = '') => ({ 'aria-invalid': errs[k] ? 'true' : undefined, 'aria-describedby': [errs[k] && `${id}-${k}-err`, extra].filter(Boolean).join(' ') || undefined });

  return (
    <section id={id} className="cb" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Tinggalkan pesan</h2>
      <p className="cb-lead">Ada yang membingungkan, mau bertanya, atau punya masukan? Tulis di sini. Kami berusaha menjawab dalam 1 hari kerja (Senin sampai Jumat, 08.00 sampai 16.00 WIB), jawabannya Anda baca di web.</p>
      <form onSubmit={submit} noValidate>
        <div className="cb-grid">
          <div className="field">
            <label className="label" htmlFor={`${id}-name`}>Nama</label>
            <input id={`${id}-name`} className="input" autoComplete="name" value={f.name} onChange={up('name')} required {...aria('name')} />
            {err('name')}
          </div>
          <div className="field">
            <label className="label" htmlFor={`${id}-phone`}>Nomor WhatsApp</label>
            <input id={`${id}-phone`} className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="0812 3456 7890" value={f.phone} onChange={up('phone')} required {...aria('phone', `${id}-phone-why`)} />
            {err('phone')}
            <div className="cb-why" id={`${id}-phone-why`}>Nomor ini hanya dipakai untuk komunikasi dengan sekretariat atau PIC Hiswana Migas DPC Surabaya.</div>
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor={`${id}-businessName`}>Nama badan usaha</label>
          <input id={`${id}-businessName`} className="input" autoComplete="organization" value={f.businessName} onChange={up('businessName')} required {...aria('businessName', `${id}-biz-why`)} />
          {err('businessName')}
          <div className="cb-why" id={`${id}-biz-why`}>Kami cocokkan dengan data anggota supaya jawabannya tepat.</div>
        </div>
        <div className="field">
          <label className="label" htmlFor={`${id}-category`}>Jenis pesan</label>
          <select id={`${id}-category`} className="input" value={f.category} onChange={up('category')}>
            {CATEGORIES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor={`${id}-message`}>Pesan</label>
          <textarea id={`${id}-message`} className="input" rows={6} maxLength={MAX} value={f.message} onChange={up('message')} required placeholder={HINT[f.category]} {...aria('message')} />
          <div className="row-between" style={{ marginTop: 4 }}>
            <span>{err('message')}</span>
            <span className="text-secondary" style={{ fontSize: 12.5 }}>{f.message.length}/{MAX}</span>
          </div>
        </div>
        {/* Kolom jebakan untuk bot: manusia tidak melihatnya. */}
        <div className="cb-hp" aria-hidden="true"><label>Situs web<input tabIndex={-1} autoComplete="off" value={f.website} onChange={up('website')} /></label></div>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {Object.keys(errs).some((k) => errs[k]) && <div className="alert alert-danger" role="alert">Beberapa isian belum benar. Periksa tanda merah di atas.</div>}
        <button type="submit" className="btn btn-primary btn-full" disabled={busy}>{busy ? 'Mengirim...' : 'Kirim pesan'}</button>
      </form>
    </section>
  );
}
