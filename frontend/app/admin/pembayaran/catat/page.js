'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '../../../../lib/api';
import { useAuthGuard } from '../../../../lib/useAuthGuard';
import PublicNav from '../../../../components/PublicNav';
import { rupiah } from '../../../../lib/format';

const KINDS = [['tunai', 'Tunai'], ['transfer', 'Transfer bank'], ['lainnya', 'Lainnya']];
const todayWib = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
const dateText = (d) => (d ? new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '');

export default function CatatPembayaranPage() {
  const ready = useAuthGuard();
  const [term, setTerm] = useState('');
  const [found, setFound] = useState(null);
  const [searching, setSearching] = useState(false);
  const [unitId, setUnitId] = useState('');
  const [periodId, setPeriodId] = useState('');
  const [st, setSt] = useState(null);
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState('tunai');
  const [paidAt, setPaidAt] = useState(todayWib());
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [recent, setRecent] = useState(null);
  const [cancelId, setCancelId] = useState('');
  const [reason, setReason] = useState('');
  const formRef = useRef(null);

  const loadRecent = () => apiFetch('/admin/payments/manual').then((d) => setRecent(d.payments)).catch(() => setRecent([]));

  useEffect(() => {
    if (!ready) return;
    loadRecent();
    const u = new URLSearchParams(window.location.search).get('unit');
    if (u) setUnitId(u);
  }, [ready]);

  useEffect(() => {
    if (!unitId) { setSt(null); return; }
    let live = true;
    apiFetch(`/admin/payments/unit-status?unitId=${unitId}${periodId ? `&periodId=${periodId}` : ''}`)
      .then((d) => { if (!live) return; setSt(d); setError(''); setAmount(String(d.kurang || '')); if (!periodId) setPeriodId(d.period.id); })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [unitId, periodId]);

  async function search(e) {
    e.preventDefault();
    if (!term.trim()) return;
    setSearching(true); setError('');
    try { setFound((await apiFetch(`/admin/owners?search=${encodeURIComponent(term.trim())}`)).owners); }
    catch (err) { setError(err.message); } finally { setSearching(false); }
  }
  function pick(id) { setUnitId(id); setPeriodId(''); setFound(null); setDone(''); setConfirming(false); setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }

  function ask(e) {
    e.preventDefault();
    setError('');
    const n = Number(amount);
    if (!n || n <= 0) return setError('Isi nominal yang diterima.');
    if (kind === 'transfer' && !reference.trim()) return setError('Isi nomor referensi atau keterangan transfer.');
    setConfirming(true);
  }
  async function save() {
    setSaving(true); setError('');
    try {
      const d = await apiFetch('/admin/payments/manual', { method: 'POST', body: JSON.stringify({ unitId, periodId, amount: Number(amount), kind, paidAt, reference, note }) });
      setDone(d.message); setConfirming(false); setUnitId(''); setSt(null); setAmount(''); setReference(''); setNote(''); setPeriodId('');
      loadRecent();
    } catch (err) { setError(err.message); setConfirming(false); } finally { setSaving(false); }
  }
  async function cancel(p) {
    setError('');
    try { await apiFetch(`/admin/payments/${p.id}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) }); setCancelId(''); setReason(''); setDone('Pembayaran dibatalkan.'); loadRecent(); }
    catch (err) { setError(err.message); }
  }

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin/pembayaran" className="backlink"><span aria-hidden="true">←</span> Kembali ke Cek bukti transfer</Link>
      </div>
      <div className="page pgx">
        <h1 className="page-title">Catat pembayaran manual</h1>
        <p className="page-subtitle">Untuk iuran yang dibayar tunai atau lewat jalur lain, bukan lewat portal. Pembayaran langsung tercatat lunas dan masuk riwayat perubahan.</p>

        {done && <div className="alert alert-success" role="status">{done}</div>}
        {error && <div className="alert alert-danger" role="alert">{error}</div>}

        {!unitId && (
          <form onSubmit={search} role="search">
            <label className="label" htmlFor="cm-q">Cari unit usaha atau pemilik</label>
            <div className="row" style={{ marginBottom: 12 }}>
              <input id="cm-q" className="input" type="search" placeholder="Nama usaha, nama pemilik, nomor unit, atau HP" value={term} onChange={(e) => setTerm(e.target.value)} />
              <button type="submit" className="btn btn-primary btn-sm" disabled={searching}>{searching ? 'Mencari...' : 'Cari'}</button>
            </div>
          </form>
        )}
        {found && !unitId && (
          <div className="stack">
            {found.length === 0 && <div className="card text-secondary">Tidak ada yang cocok.</div>}
            {found.map((o) => (
              <div className="card" key={o.id}>
                <b>{o.full_name}</b>
                {o.business_units.length === 0 && <div className="text-secondary" style={{ fontSize: 13.5 }}>Belum ada unit usaha.</div>}
                {o.business_units.map((u) => (
                  <div className="row-between" key={u.id} style={{ marginTop: 8, gap: 10 }}>
                    <div style={{ minWidth: 0 }}><div style={{ fontSize: 14.5 }}>{u.business_name}</div><div className="text-secondary" style={{ fontSize: 13 }}>{[u.business_type, u.unit_number, u.city].filter(Boolean).join(' · ')}</div></div>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => pick(u.id)}>Pilih</button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {unitId && st && (
          <form ref={formRef} className="card" onSubmit={ask} style={{ scrollMarginTop: 90 }}>
            <div className="row-between" style={{ alignItems: 'flex-start', gap: 10 }}>
              <div style={{ minWidth: 0 }}>
                <b>{st.unit.business_name}</b>{st.unit.unit_number && <span className="text-secondary"> · {st.unit.unit_number}</span>}
                <div className="text-secondary" style={{ fontSize: 13.5 }}>{st.unit.owner_name}</div>
              </div>
              <button type="button" className="ad-linkbtn" onClick={() => { setUnitId(''); setSt(null); setConfirming(false); }}>Ganti unit</button>
            </div>

            <div className="field" style={{ marginTop: 14 }}>
              <label className="label" htmlFor="cm-period">Tahun iuran</label>
              <select id="cm-period" className="input" value={periodId || st.period.id} onChange={(e) => setPeriodId(e.target.value)}>
                {st.periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <p className="text-secondary" style={{ fontSize: 14, margin: '-6px 0 14px' }}>
              Iuran sampai bulan ini {rupiah(st.due)}, sudah dibayar {rupiah(st.paid)}. {st.kurang > 0 ? <b style={{ color: 'var(--text-primary)' }}>Kekurangan {rupiah(st.kurang)}.</b> : 'Sudah lunas.'}
            </p>

            <fieldset className="ps-tone" style={{ marginBottom: 12 }}>
              <legend className="label">Cara bayar</legend>
              <div className="chips" role="radiogroup">
                {KINDS.map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>{t}</button>)}
              </div>
            </fieldset>

            <div className="field">
              <label className="label" htmlFor="cm-amount">Nominal yang diterima (Rp)</label>
              <input id="cm-amount" className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, ''))} />
              {Number(amount) > 0 && <div className="text-secondary" style={{ fontSize: 13, marginTop: 4 }}>{rupiah(amount)}{st.kurang > 0 && Number(amount) < st.kurang ? `. Masih kurang ${rupiah(st.kurang - Number(amount))}.` : ''}{st.kurang > 0 && Number(amount) > st.kurang ? `. Lebih ${rupiah(Number(amount) - st.kurang)} dari kekurangan.` : ''}</div>}
            </div>
            <div className="field">
              <label className="label" htmlFor="cm-date">Tanggal diterima</label>
              <input id="cm-date" className="input" type="date" max={todayWib()} value={paidAt} onChange={(e) => setPaidAt(e.target.value)} />
            </div>
            <div className="field">
              <label className="label" htmlFor="cm-ref">{kind === 'transfer' ? 'Nomor referensi atau keterangan transfer' : 'Nomor kuitansi (boleh dikosongkan)'}</label>
              <input id="cm-ref" className="input" value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
            <div className="field">
              <label className="label" htmlFor="cm-note">Catatan (boleh dikosongkan)</label>
              <input id="cm-note" className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Misal: diterima bendahara saat rapat" />
            </div>

            {!confirming && <button type="submit" className="btn btn-primary btn-full">Periksa dan catat</button>}
            {confirming && (
              <div className="alert" role="alertdialog" aria-label="Konfirmasi catat pembayaran" style={{ background: '#FFF6E0', border: '1px solid #F2D48A', color: '#5C4100' }}>
                <b>Catat {rupiah(amount)} ({KINDS.find((k) => k[0] === kind)[1].toLowerCase()}) untuk {st.unit.business_name}?</b>
                <p style={{ margin: '6px 0 12px', fontSize: 14 }}>Unit akan langsung dihitung sudah membayar sebesar itu pada {st.periods.find((p) => p.id === (periodId || st.period.id))?.name}. Kalau keliru, pembayaran bisa dibatalkan dari daftar di bawah.</p>
                <div className="adm-actions">
                  <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={save}>{saving ? 'Mencatat...' : 'Ya, catat sekarang'}</button>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={saving} onClick={() => setConfirming(false)}>Kembali mengedit</button>
                </div>
              </div>
            )}
          </form>
        )}

        <h2 className="ad-h2" style={{ marginTop: 28 }}>Pembayaran manual terakhir</h2>
        {!recent && <div className="text-muted">Memuat...</div>}
        {recent && recent.length === 0 && <div className="card text-secondary">Belum ada pembayaran manual yang dicatat dari sini.</div>}
        <ul className="ps-units">
          {recent && recent.map((p) => (
            <li key={p.id} className="ps-unit" style={{ flexWrap: 'wrap' }}>
              <div className="ps-unit-main">
                <b>{p.business_name}</b>{p.unit_number && <span className="text-secondary"> · {p.unit_number}</span>}
                <div className="text-secondary" style={{ fontSize: 13 }}>{p.owner_name} · {p.period_name} · {dateText(p.verified_at)}</div>
                <div className="text-secondary" style={{ fontSize: 13 }}>{p.note}{p.reference ? ` (ref. ${p.reference})` : ''}</div>
                {p.status === 'cancelled' && <div style={{ fontSize: 13, color: 'var(--danger)' }}>{p.reject_reason}</div>}
              </div>
              <div className="ps-unit-amt">
                <b>{rupiah(p.amount)}</b>
                {p.status === 'cancelled' ? <span className="pill mute">Dibatalkan</span> : cancelId !== p.id && <button type="button" className="ad-linkbtn" onClick={() => { setCancelId(p.id); setReason(''); }}>Batalkan</button>}
              </div>
              {cancelId === p.id && (
                <div style={{ flexBasis: '100%' }}>
                  <label className="label" htmlFor={`rs-${p.id}`}>Alasan pembatalan</label>
                  <input id={`rs-${p.id}`} className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
                  <div className="adm-actions" style={{ marginTop: 8 }}>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => cancel(p)}>Ya, batalkan pembayaran</button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCancelId('')}>Tidak</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
