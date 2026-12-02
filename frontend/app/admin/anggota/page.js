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


function CopyBtn({ text, label = 'Salin' }) {
  const [done, setDone] = useState(false);
  async function go() {
    try { await navigator.clipboard.writeText(text); }
    catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} ta.remove(); }
    setDone(true); setTimeout(() => setDone(false), 2500);
  }
  return <button type="button" className="btn btn-secondary btn-sm" onClick={go}>{done ? 'Tersalin' : label}</button>;
}

// Password sementara tampil sekali saja setelah dibuat.
function TempPassword({ info, phone, onClose }) {
  return (
    <div className="alert" role="status" style={{ background: '#FFF6E0', border: '1px solid #F2D48A', color: '#5C4100', marginBottom: 12 }}>
      <b>{info.title}</b>
      <p style={{ margin: '6px 0 8px', fontSize: 14 }}>Password sementara ini hanya tampil sekarang. Sampaikan ke pemilik; mereka akan diminta membuat password baru saat masuk.</p>
      <div className="tp-box"><span className="text-secondary" style={{ fontSize: 12.5 }}>Nomor masuk: {formatPhone(phone)}</span><code className="tp-code">{info.password}</code></div>
      {info.waSent === true && <p style={{ margin: '8px 0 0', fontSize: 13.5 }}>Sudah dikirim lewat WhatsApp.</p>}
      {info.waSent === false && <p style={{ margin: '8px 0 0', fontSize: 13.5 }}>Pengiriman WhatsApp gagal. Salin dan kirim sendiri.</p>}
      <div className="adm-actions" style={{ marginTop: 10 }}>
        <CopyBtn text={info.password} label="Salin password" />
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>Tutup</button>
      </div>
    </div>
  );
}

function AddOwnerForm({ onDone, onCancel }) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [sendWa, setSendWa] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function save(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      const d = await apiFetch('/admin/owners', { method: 'POST', body: JSON.stringify({ fullName, phone, sendWhatsApp: sendWa }) });
      onDone(d);
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }
  return (
    <form className="card" onSubmit={save} style={{ marginBottom: 16 }} aria-label="Tambah pemilik baru">
      <h2 className="pf-h">Tambah pemilik baru</h2>
      <Field id="n-name" label="Nama pemilik" value={fullName} onChange={setFullName} autoComplete="off" />
      <Field id="n-phone" label="Nomor WhatsApp" value={phone} onChange={setPhone} type="tel" inputMode="tel" autoComplete="off" />
      <label className="check"><input type="checkbox" checked={sendWa} onChange={(e) => setSendWa(e.target.checked)} /> Kirim password sementara lewat WhatsApp</label>
      <p className="text-secondary" style={{ fontSize: 13, margin: '0 0 12px' }}>Unit usaha ditambahkan setelah pemilik tersimpan.</p>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="row">
        <button disabled={saving} type="submit" className="btn btn-primary btn-sm">{saving ? 'Menyimpan...' : 'Simpan pemilik'}</button>
        <button type="button" onClick={onCancel} className="btn btn-secondary btn-sm">Batal</button>
      </div>
    </form>
  );
}

function AddUnitForm({ owner, onSaved, onCancel }) {
  const [form, setForm] = useState({ businessName: '', businessType: '', unitNumber: '', address: '', city: '', contactEmail: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const up = (f) => (v) => setForm((x) => ({ ...x, [f]: v }));
  async function save(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try { await apiFetch(`/admin/owners/${owner.id}/units`, { method: 'POST', body: JSON.stringify(form) }); onSaved(); }
    catch (err) { setError(err.message); } finally { setSaving(false); }
  }
  const p = `a-${owner.id}`;
  return (
    <form className="card" onSubmit={save} style={{ margin: '8px 0' }} aria-label={`Tambah unit usaha untuk ${owner.full_name}`}>
      <Field id={`${p}-name`} label="Nama usaha" value={form.businessName} onChange={up('businessName')} />
      <Field id={`${p}-type`} label="Bidang usaha (misal SPBU, Agen LPG)" value={form.businessType} onChange={up('businessType')} />
      <Field id={`${p}-no`} label="Nomor unit (boleh dikosongkan)" value={form.unitNumber} onChange={up('unitNumber')} />
      <Field id={`${p}-addr`} label="Alamat (boleh dikosongkan)" value={form.address} onChange={up('address')} />
      <Field id={`${p}-city`} label="Kota/Kabupaten" value={form.city} onChange={up('city')} />
      <Field id={`${p}-mail`} label="Email (boleh dikosongkan)" value={form.contactEmail} onChange={up('contactEmail')} type="email" inputMode="email" />
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <div className="row">
        <button disabled={saving} type="submit" className="btn btn-primary btn-sm">{saving ? 'Menyimpan...' : 'Simpan unit usaha'}</button>
        <button type="button" onClick={onCancel} className="btn btn-secondary btn-sm">Batal</button>
      </div>
    </form>
  );
}

function BulkReset() {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState(null);
  const [sendWa, setSendWa] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState(null);

  async function start() {
    setOpen(true); setErr(''); setResult(null);
    try { setInfo(await apiFetch('/admin/owners/bulk-reset', { method: 'POST', body: JSON.stringify({}) })); }
    catch (e) { setErr(e.message || 'Gagal memuat.'); }
  }
  async function run() {
    setBusy(true); setErr('');
    try { setResult(await apiFetch('/admin/owners/bulk-reset', { method: 'POST', body: JSON.stringify({ confirm: true, sendWhatsApp: sendWa }) })); }
    catch (e) { setErr(e.message || 'Gagal membuat password.'); }
    setBusy(false);
  }
  function download() {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['Nama', 'Nomor', 'Password sementara', 'WhatsApp'].map(q).join(',')]
      .concat(result.rows.map((r) => [r.name, r.phone, r.password, r.wa === null ? 'tidak dikirim' : r.wa ? 'terkirim' : 'gagal'].map(q).join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'password-sementara-anggota.csv'; a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!open) return <button type="button" className="btn btn-secondary btn-sm" style={{ marginBottom: 16, marginLeft: 8 }} onClick={start}>Buat password semua anggota</button>;
  return (
    <div className="alert" role="alertdialog" aria-label="Buat password semua anggota" style={{ background: '#FFF6E0', border: '1px solid #F2D48A', color: '#5C4100', marginBottom: 16 }}>
      <b>Buat password semua anggota</b>
      {err && <div className="alert alert-danger" role="alert" style={{ marginTop: 8 }}>{err}</div>}
      {!info && !err && <p style={{ margin: '6px 0 0', fontSize: 14 }}>Memuat...</p>}
      {info && !result && (
        <>
          <p style={{ margin: '6px 0 10px', fontSize: 14 }}>
            {info.total} anggota akan mendapat password sementara yang berbeda-beda ({info.withPassword} di antaranya sudah punya password, yang lama tidak berlaku lagi). Akun admin dan akun Anda tidak ikut.
            {info.noPhone > 0 && ` ${info.noPhone} anggota tanpa nomor WhatsApp dilewati.`} Semua wajib menggantinya saat masuk.
          </p>
          <label className="check"><input type="checkbox" checked={sendWa} onChange={(e) => setSendWa(e.target.checked)} /> Kirim lewat WhatsApp ke tiap anggota</label>
          <div className="adm-actions">
            <button type="button" disabled={busy || !info.total} className="btn btn-primary btn-sm" onClick={run}>{busy ? 'Membuat...' : `Buat untuk ${info.total} anggota`}</button>
            <button type="button" disabled={busy} className="btn btn-secondary btn-sm" onClick={() => setOpen(false)}>Batal</button>
          </div>
        </>
      )}
      {result && (
        <>
          <p style={{ margin: '6px 0 10px', fontSize: 14 }}>
            {result.done} password dibuat. Daftar ini hanya tampil sekali, unduh sekarang.
            {result.rows.some((r) => r.wa === false) && ` ${result.rows.filter((r) => r.wa === false).length} pesan WhatsApp gagal, kirim manual dari file.`}
          </p>
          <div className="adm-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={download}>Unduh daftar (Excel)</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setOpen(false); setResult(null); setInfo(null); }}>Selesai</button>
          </div>
        </>
      )}
    </div>
  );
}

export default function KelolaAnggotaPage() {
  const ready = useAuthGuard();
  const myId = (() => { try { return JSON.parse(atob(localStorage.getItem('token').split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).ownerId; } catch { return null; } })();
  const [search, setSearch] = useState('');
  const [owners, setOwners] = useState(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editingOwner, setEditingOwner] = useState(null);
  const [editingUnit, setEditingUnit] = useState(null);
  const [adding, setAdding] = useState(false);
  const [addingUnitFor, setAddingUnitFor] = useState(null);
  const [tempInfo, setTempInfo] = useState(null);   // { ownerId, title, password, waSent, phone }
  const [resetting, setResetting] = useState(null);  // ownerId yang sedang dikonfirmasi/diproses
  const [resetBusy, setResetBusy] = useState(false);
  const [resetErr, setResetErr] = useState('');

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

  async function doReset(owner, sendWa) {
    setResetBusy(true); setResetErr('');
    try {
      const d = await apiFetch(`/admin/owners/${owner.id}/reset-password`, { method: 'POST', body: JSON.stringify({ sendWhatsApp: sendWa }) });
      setTempInfo({ ownerId: owner.id, title: `Password sementara untuk ${owner.full_name}`, password: d.tempPassword, waSent: d.waSent, phone: owner.phone });
      setResetting(null); load();
    } catch (err) { setResetErr(err.message); } finally { setResetBusy(false); }
  }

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

      {!adding && <button type="button" className="btn btn-secondary btn-sm" style={{ marginBottom: 16 }} onClick={() => { setAdding(true); setTempInfo(null); }}>+ Tambah pemilik baru</button>}
      <BulkReset />
      {adding && (
        <AddOwnerForm
          onCancel={() => setAdding(false)}
          onDone={(d) => { setAdding(false); setTempInfo({ ownerId: d.owner.id, title: `Pemilik ${d.owner.full_name} ditambahkan`, password: d.tempPassword, waSent: d.waSent, phone: d.owner.phone }); setSearch(d.owner.phone); setAddingUnitFor(d.owner.id); apiFetch(`/admin/owners?search=${encodeURIComponent(d.owner.phone)}`).then((r) => { setOwners(r.owners); setTotal(r.total ?? r.owners.length); }); }}
        />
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
                <div className="adm-actions">
                  <button onClick={() => setEditingOwner(owner.id)} className="btn btn-secondary btn-sm">Edit</button>
                  {owner.phone && owner.id !== myId && <button onClick={() => { setResetting(owner.id); setResetErr(''); setTempInfo(null); }} className="btn btn-secondary btn-sm">{owner.has_password ? 'Reset password' : 'Buat password'}</button>}
                </div>
              </div>
            )}
            {resetting === owner.id && (
              <div className="alert" role="alertdialog" aria-label="Konfirmasi reset password" style={{ background: '#FFF6E0', border: '1px solid #F2D48A', color: '#5C4100', marginBottom: 12 }}>
                <b>{owner.has_password ? `Reset password ${owner.full_name}?` : `Buat password untuk ${owner.full_name}?`}</b>
                <p style={{ margin: '6px 0 12px', fontSize: 14 }}>{owner.role === 'admin' && <b>Ini akun admin. </b>}{owner.has_password ? 'Password lama tidak berlaku lagi.' : 'Pemilik ini belum punya password.'} Password sementara baru tampil sekali, dan pemilik wajib menggantinya saat masuk.</p>
                {resetErr && <div className="alert alert-danger" role="alert">{resetErr}</div>}
                <div className="adm-actions">
                  <button type="button" disabled={resetBusy} className="btn btn-primary btn-sm" onClick={() => doReset(owner, false)}>{resetBusy ? 'Membuat...' : 'Buat password'}</button>
                  <button type="button" disabled={resetBusy} className="btn btn-secondary btn-sm" onClick={() => doReset(owner, true)}>Buat dan kirim lewat WhatsApp</button>
                  <button type="button" disabled={resetBusy} className="btn btn-secondary btn-sm" onClick={() => setResetting(null)}>Batal</button>
                </div>
              </div>
            )}
            {tempInfo && tempInfo.ownerId === owner.id && <TempPassword info={tempInfo} phone={tempInfo.phone} onClose={() => setTempInfo(null)} />}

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
              {addingUnitFor === owner.id
                ? <AddUnitForm owner={owner} onCancel={() => setAddingUnitFor(null)} onSaved={() => { setAddingUnitFor(null); load(); }} />
                : <button type="button" className="btn btn-secondary btn-sm" style={{ marginTop: 6 }} onClick={() => setAddingUnitFor(owner.id)}>+ Tambah unit usaha</button>}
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
