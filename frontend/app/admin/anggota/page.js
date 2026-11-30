'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';
import { formatPhone } from '../../../lib/format';

function Field({ id, label, value, onChange, type = 'text', inputMode, autoComplete }) {
  return (
    <div className="field" style={{ marginBottom: 10 }}>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} className="input" type={type} inputMode={inputMode} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function OwnerEditForm({ owner, onSaved, onCancel }) {
  const [fullName, setFullName] = useState(owner.full_name);
  const [phone, setPhone] = useState(owner.phone || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/admin/owners/${owner.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ fullName, phone }),
      });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 10 }}>
      <Field id={`o-name-${owner.id}`} label="Nama pemilik" value={fullName} onChange={setFullName} />
      <Field id={`o-phone-${owner.id}`} label="Nomor WhatsApp" value={phone} onChange={setPhone} type="tel" inputMode="tel" />
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="row">
        <button disabled={saving} onClick={handleSave} className="btn btn-primary btn-sm">
          {saving ? 'Menyimpan...' : 'Simpan'}
        </button>
        <button onClick={onCancel} className="btn btn-secondary btn-sm">Batal</button>
      </div>
    </div>
  );
}

function UnitEditForm({ unit, onSaved, onCancel }) {
  const [form, setForm] = useState({
    businessName: unit.business_name || '',
    businessType: unit.business_type || '',
    unitNumber: unit.unit_number || '',
    address: unit.address || '',
    city: unit.city || '',
    contactEmail: unit.contact_email || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    try {
      await apiFetch(`/admin/business-units/${unit.id}`, { method: 'PATCH', body: JSON.stringify(form) });
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card" style={{ marginBottom: 10 }}>
      <Field id={`u-businessName-${unit.id}`} label="Nama usaha" value={form.businessName} onChange={(v) => update('businessName', v)} />
      <Field id={`u-businessType-${unit.id}`} label="Bidang usaha" value={form.businessType} onChange={(v) => update('businessType', v)} />
      <Field id={`u-unitNumber-${unit.id}`} label="Nomor unit" value={form.unitNumber} onChange={(v) => update('unitNumber', v)} />
      <Field id={`u-address-${unit.id}`} label="Alamat" value={form.address} onChange={(v) => update('address', v)} />
      <Field id={`u-city-${unit.id}`} label="Kota" value={form.city} onChange={(v) => update('city', v)} />
      <Field id={`u-contactEmail-${unit.id}`} label="Email" value={form.contactEmail} onChange={(v) => update('contactEmail', v)} type="email" inputMode="email" />
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="row">
        <button disabled={saving} onClick={handleSave} className="btn btn-primary btn-sm">
          {saving ? 'Menyimpan...' : 'Simpan'}
        </button>
        <button onClick={onCancel} className="btn btn-secondary btn-sm">Batal</button>
      </div>
    </div>
  );
}

export default function KelolaAnggotaPage() {
  const ready = useAuthGuard();
  const [search, setSearch] = useState('');
  const [owners, setOwners] = useState(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editingOwner, setEditingOwner] = useState(null);
  const [editingUnit, setEditingUnit] = useState(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch(`/admin/owners?search=${encodeURIComponent(search)}`);
      setOwners(data.owners);
      setTotal(data.total ?? data.owners.length);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!ready) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    load();
  }

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page-wide pgx">
      <h1 className="page-title">Kelola data anggota</h1>
      <p className="page-subtitle">Cari pemilik atau unit usaha, lalu perbaiki datanya langsung dari sini. Tidak perlu mengimpor ulang Excel.</p>

      <form onSubmit={handleSearchSubmit} className="row" style={{ marginBottom: 12 }} role="search">
        <label className="sr-only" htmlFor="cari-anggota">Cari anggota</label>
        <input
          id="cari-anggota"
          className="input"
          type="search"
          placeholder="Cari nama, usaha, unit, atau HP"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="submit" className="btn btn-primary btn-sm" disabled={loading}>{loading ? 'Mencari...' : 'Cari'}</button>
      </form>
      {owners && (
        <p className="text-secondary" style={{ fontSize: 13.5, marginBottom: 16 }} aria-live="polite">
          {total > owners.length ? `Menampilkan ${owners.length} dari ${total} pemilik. Ketik kata kunci untuk mempersempit.` : `${total} pemilik ditemukan.`}
        </p>
      )}

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {!owners && <div className="text-muted">Memuat...</div>}

      <div className="stack">
        {owners && owners.map((owner) => (
          <div className="card" key={owner.id}>
            {editingOwner === owner.id ? (
              <OwnerEditForm
                owner={owner}
                onCancel={() => setEditingOwner(null)}
                onSaved={() => { setEditingOwner(null); load(); }}
              />
            ) : (
              <div className="row-between" style={{ marginBottom: 12 }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{owner.full_name} {owner.role === 'admin' && <span className="pill">Admin</span>}</div>
                  <div className="text-secondary" style={{ fontSize: 13.5 }}>{formatPhone(owner.phone) || 'Nomor belum diisi'}</div>
                </div>
                <button onClick={() => setEditingOwner(owner.id)} className="btn btn-secondary btn-sm">Edit</button>
              </div>
            )}

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              {owner.business_units.map((unit) => (
                <div key={unit.id} style={{ marginBottom: 8 }}>
                  {editingUnit === unit.id ? (
                    <UnitEditForm
                      unit={unit}
                      onCancel={() => setEditingUnit(null)}
                      onSaved={() => { setEditingUnit(null); load(); }}
                    />
                  ) : (
                    <div className="row-between">
                      <div>
                        <div style={{ fontSize: 14.5, fontWeight: 500 }}>{unit.business_name}</div>
                        <div className="text-secondary" style={{ fontSize: 13 }}>{[unit.business_type, unit.unit_number ? `No. ${unit.unit_number}` : 'Nomor unit belum diisi', unit.city].filter(Boolean).join(' · ')}</div>
                      </div>
                      <button onClick={() => setEditingUnit(unit.id)} className="btn btn-secondary btn-sm">Edit</button>
                    </div>
                  )}
                </div>
              ))}
              {owner.business_units.length === 0 && (
                <div className="text-secondary" style={{ fontSize: 13.5 }}>Belum ada unit usaha.</div>
              )}
            </div>
          </div>
        ))}
        {owners && owners.length === 0 && (
          <div className="card text-secondary"><b style={{ color: 'var(--text-primary)' }}>Tidak ada yang cocok.</b><br />Coba nama usaha, nomor unit, atau nomor HP dengan format 0812... atau 62812...</div>
        )}
      </div>
    </div>
    </div>
  );
}
