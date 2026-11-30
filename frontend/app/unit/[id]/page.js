'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { apiFetch } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';
import { formatPhone, statusLabel } from '../../../lib/format';

export default function UnitDetailPage() {
  const ready = useAuthGuard();
  const { id } = useParams();
  const [unit, setUnit] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(false);
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [activeWhatsapp, setActiveWhatsapp] = useState('');

  useEffect(() => {
    if (!ready) return;
    apiFetch(`/owners/me/units/${id}`)
      .then((data) => {
        setUnit(data.unit);
        setAddress(data.unit.address || '');
        setCity(data.unit.city || '');
        setContactEmail(data.unit.contact_email || '');
        setActiveWhatsapp(data.unit.active_whatsapp || '');
      })
      .catch((err) => setError(err.message));
  }, [ready, id]);

  async function handleSave(e) {
    e.preventDefault();
    setError(''); setMessage('');
    try {
      await apiFetch(`/owners/me/units/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ address, city, contactEmail, activeWhatsapp }),
      });
      setMessage('Data tersimpan.');
      setEditing(false);
      setUnit({ ...unit, address, city, contact_email: contactEmail, active_whatsapp: activeWhatsapp });
    } catch (err) {
      setError(err.message);
    }
  }

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div className="page pgx">
        <Link href="/dashboard" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard</Link>

        <div aria-live="polite">
          {message && <div className="alert alert-success mt-24" role="status">{message}</div>}
          {error && <div className="alert alert-danger mt-24" role="alert">{error}</div>}
        </div>
        {!unit && !error && <div className="text-muted mt-24">Memuat...</div>}

        {unit && (
          <>
            <h1 className="page-title" style={{ marginTop: 16 }}>{unit.business_name}</h1>
            <p className="page-subtitle">{[unit.business_type, unit.unit_number ? `No. ${unit.unit_number}` : null].filter(Boolean).join(' · ')}</p>

            <div className="card" style={{ marginBottom: 16 }}>
              <dl className="kv">
                <dt>Total dibayar</dt><dd>Rp{Number(unit.total_dibayar).toLocaleString('id-ID')}</dd>
                <dt>Status unit</dt><dd><span className={`pill ${unit.status === 'active' ? 'ok' : 'mute'}`}>{statusLabel(unit.status)}</span></dd>
              </dl>
              <Link href="/dashboard" className="btn btn-secondary btn-sm" style={{ marginTop: 14 }}>Lihat tagihan iuran</Link>
            </div>

            <div className="card">
              <h2 className="pf-h">Data usaha</h2>
              {!editing ? (
                <>
                  <dl className="kv" style={{ marginBottom: 16 }}>
                    <dt>Alamat</dt><dd className={unit.address ? '' : 'empty'}>{unit.address || 'Belum diisi'}</dd>
                    <dt>Kota/Kabupaten</dt><dd className={unit.city ? '' : 'empty'}>{unit.city || 'Belum diisi'}</dd>
                    <dt>Email</dt><dd className={unit.contact_email ? '' : 'empty'}>{unit.contact_email || 'Belum diisi'}</dd>
                    <dt>WhatsApp aktif</dt><dd className={unit.active_whatsapp ? '' : 'empty'}>{formatPhone(unit.active_whatsapp) || 'Belum diisi'}</dd>
                  </dl>
                  <button onClick={() => setEditing(true)} className="btn btn-secondary btn-sm">Ubah data</button>
                </>
              ) : (
                <form onSubmit={handleSave}>
                  <div className="field" style={{ marginBottom: 10 }}>
                    <label className="label" htmlFor="address">Alamat</label>
                    <input id="address" className="input" type="text" autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} />
                  </div>
                  <div className="field" style={{ marginBottom: 10 }}>
                    <label className="label" htmlFor="city">Kota/Kabupaten</label>
                    <input id="city" className="input" type="text" autoComplete="address-level2" value={city} onChange={(e) => setCity(e.target.value)} />
                  </div>
                  <div className="field" style={{ marginBottom: 10 }}>
                    <label className="label" htmlFor="contactEmail">Email</label>
                    <input id="contactEmail" className="input" type="email" autoComplete="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
                  </div>
                  <div className="field" style={{ marginBottom: 14 }}>
                    <label className="label" htmlFor="activeWhatsapp">WhatsApp aktif</label>
                    <input id="activeWhatsapp" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="Contoh: 0812 3456 7890" value={activeWhatsapp} onChange={(e) => setActiveWhatsapp(e.target.value)} />
                  </div>
                  <div className="row">
                    <button type="submit" className="btn btn-primary btn-sm">Simpan</button>
                    <button type="button" onClick={() => setEditing(false)} className="btn btn-secondary btn-sm">Batal</button>
                  </div>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
