'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { apiFetch, downloadFile } from '../lib/api';
import { formatPhone, rupiah } from '../lib/format';

const VIEWS = [['type', 'Per bidang usaha'], ['city', 'Per kota'], ['combo', 'Gabungan']];
const STATUSES = [['kurang', 'Belum lunas'], ['lunas', 'Sudah lunas'], ['semua', 'Semua']];
const pctText = (n) => `${String(n).replace('.', ',')}%`;

function qs({ periodId, types, cities, status, q }) {
  const p = new URLSearchParams();
  if (periodId) p.set('periodId', periodId);
  types.forEach((t) => p.append('type', t));
  cities.forEach((c) => p.append('city', c));
  if (status) p.set('status', status);
  if (q) p.set('q', q);
  return p.toString();
}

/* ---------- Dropdown multi-pilih dengan pencarian ---------- */
function FilterMenu({ label, options, selected, onChange }) {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const wrap = useRef(null);
  const btn = useRef(null);
  const searchable = options.length > 6;

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => { if (wrap.current && !wrap.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const shown = options.filter((o) => o.label.toLowerCase().includes(term.trim().toLowerCase()));
  const toggle = (key) => onChange(selected.includes(key) ? selected.filter((x) => x !== key) : [...selected, key]);
  const labelOf = (k) => options.find((o) => o.key === k)?.label || k;
  const summary = selected.length === 0 ? 'Semua' : selected.length === 1 ? labelOf(selected[0]) : `${selected.length} dipilih`;

  return (
    <div className="ps-menu" ref={wrap}>
      <button ref={btn} type="button" className={'ps-menu-btn' + (selected.length ? ' on' : '')} aria-haspopup="true" aria-expanded={open} onClick={() => { setOpen((v) => !v); setTerm(''); }}>
        <span className="ps-menu-label">{label}</span>
        <span className="ps-menu-val">{summary}</span>
        <span aria-hidden="true" className="ps-caret">▾</span>
      </button>
      {open && (
        <div className="ps-pop" role="group" aria-label={`Pilih ${label}`}>
          {searchable && (
            <input className="input ps-search" type="search" autoFocus placeholder={`Cari ${label.toLowerCase()}`} aria-label={`Cari ${label.toLowerCase()}`} value={term} onChange={(e) => setTerm(e.target.value)} />
          )}
          <div className="ps-opts">
            {shown.length === 0 && <div className="text-secondary" style={{ padding: '10px 4px', fontSize: 14 }}>Tidak ada yang cocok.</div>}
            {shown.map((o) => (
              <label key={o.key} className="ps-opt">
                <input type="checkbox" checked={selected.includes(o.key)} onChange={() => toggle(o.key)} />
                <span className="ps-opt-name">{o.label}</span>
                <span className="ps-opt-n">{o.count}</span>
              </label>
            ))}
          </div>
          <div className="ps-pop-foot">
            <button type="button" className="ad-linkbtn" disabled={selected.length === 0} onClick={() => onChange([])}>Kosongkan</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setOpen(false); btn.current?.focus(); }}>Selesai</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Pengingat WhatsApp ---------- */
function Reminder({ periodId, types, cities, onClose }) {
  const [tone, setTone] = useState('ramah');
  const [includeRecent, setIncludeRecent] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState('');
  const key = JSON.stringify([periodId, types, cities, tone, includeRecent]);

  useEffect(() => {
    let live = true;
    setPreview(null); setError(''); setConfirming(false);
    apiFetch('/admin/payment-stats/remind', { method: 'POST', body: JSON.stringify({ periodId, type: types, city: cities, tone, includeRecent }) })
      .then((d) => live && setPreview(d))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function send() {
    setSending(true); setError(''); setConfirming(false);
    try {
      const d = await apiFetch('/admin/payment-stats/remind', { method: 'POST', body: JSON.stringify({ periodId, type: types, city: cities, tone, includeRecent, confirm: true }) });
      setResult(d.message);
      setPreview(null);
    } catch (e) { setError(e.message); }
    finally { setSending(false); }
  }

  return (
    <div className="ps-remind" role="region" aria-label="Kirim pengingat WhatsApp">
      <div className="row-between" style={{ alignItems: 'center' }}>
        <h3 className="pf-h" style={{ margin: 0 }}>Kirim pengingat WhatsApp</h3>
        <button type="button" className="ad-linkbtn" onClick={onClose}>Tutup</button>
      </div>
      <p className="text-secondary" style={{ fontSize: 13.5, margin: '6px 0 12px' }}>
        Pesan dikirim hanya ke pemilik yang unitnya belum lunas pada daftar yang sedang tampil (ikut filter di atas). Satu pemilik menerima satu pesan yang memuat semua unitnya.
      </p>

      <fieldset className="ps-tone">
        <legend className="label">Nada pesan</legend>
        <label className="check"><input type="radio" name="tone" checked={tone === 'ramah'} onChange={() => setTone('ramah')} /> Ramah (pengingat pertama)</label>
        <label className="check"><input type="radio" name="tone" checked={tone === 'tegas'} onChange={() => setTone('tegas')} /> Lebih tegas (pengingat lanjutan)</label>
      </fieldset>

      {error && <div className="alert alert-danger" role="alert" style={{ marginTop: 10 }}>{error}</div>}
      {result && <div className="alert alert-success" role="status" style={{ marginTop: 10 }}>{result}</div>}
      {!result && !preview && !error && <div className="text-muted" style={{ marginTop: 10 }}>Menyiapkan pratinjau...</div>}

      {!result && preview && (
        <>
          <p style={{ margin: '12px 0 4px', fontSize: 14.5 }}>
            <b>{preview.recipients}</b> pemilik akan menerima pesan.
            {preview.skippedRecent > 0 && <> {preview.skippedRecent} dilewati karena sudah diingatkan dalam 7 hari terakhir.</>}
            {preview.withoutPhone > 0 && <> {preview.withoutPhone} unit tidak punya nomor HP.</>}
          </p>
          {preview.skippedRecent > 0 && (
            <label className="check"><input type="checkbox" checked={includeRecent} onChange={(e) => setIncludeRecent(e.target.checked)} /> Tetap kirim ke yang sudah diingatkan minggu ini</label>
          )}
          {preview.sample && (
            <div style={{ marginTop: 10 }}>
              <div className="label">Contoh pesan (untuk {preview.sample.name})</div>
              <pre className="ps-sample">{preview.sample.text}</pre>
            </div>
          )}
          {preview.recipients === 0 && <div className="alert" style={{ marginTop: 10 }}>Tidak ada penerima untuk filter ini.</div>}
          {preview.recipients > 0 && !confirming && (
            <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} disabled={sending} onClick={() => setConfirming(true)}>
              {sending ? 'Mengirim...' : `Periksa dan kirim ke ${preview.recipients} pemilik`}
            </button>
          )}
          {confirming && (
            <div className="alert" role="alertdialog" aria-label="Konfirmasi kirim pengingat" style={{ background: '#FFF6E0', border: '1px solid #F2D48A', color: '#5C4100', marginTop: 12 }}>
              <b>Kirim pengingat ke {preview.recipients} pemilik sekarang?</b>
              <p style={{ margin: '6px 0 12px' }}>Pesan yang sudah terkirim tidak bisa ditarik kembali.</p>
              <div className="adm-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={send}>Ya, kirim sekarang</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirming(false)}>Batal</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ---------- Daftar nama unit ---------- */
function UnitList({ periodId, types, cities }) {
  const [status, setStatus] = useState('kurang');
  const [term, setTerm] = useState('');
  const [q, setQ] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(20);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [remind, setRemind] = useState(false);

  useEffect(() => { const t = setTimeout(() => setQ(term.trim()), 300); return () => clearTimeout(t); }, [term]);
  useEffect(() => { setLimit(20); }, [status, q, periodId, types, cities]);

  useEffect(() => {
    let live = true;
    setData(null);
    apiFetch(`/admin/payment-stats/units?${qs({ periodId, types, cities, status, q })}`)
      .then((d) => { if (live) { setData(d); setError(''); } })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [periodId, types, cities, status, q]);

  async function copy() {
    if (!data) return;
    const text = data.units.map((u) => `${u.business_name}${u.unit_number ? ` (${u.unit_number})` : ''} | ${u.owner_name} | ${u.phone ? formatPhone(u.phone) : 'tanpa HP'} | ${u.lunas ? 'Lunas' : 'Kurang ' + rupiah(u.kurang)}`).join('\n');
    try { await navigator.clipboard.writeText(text); setNote(`${data.units.length} baris disalin.`); }
    catch {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); setNote(`${data.units.length} baris disalin.`); } catch { setNote('Tidak bisa menyalin. Coba unduh Excel.'); }
      ta.remove();
    }
    setTimeout(() => setNote(''), 3000);
  }
  async function download() {
    setBusy(true); setNote('');
    try { await downloadFile(`/admin/payment-stats/units.xlsx?${qs({ periodId, types, cities, status, q })}`, 'daftar-iuran.xlsx'); }
    catch (e) { setNote(e.message); }
    finally { setBusy(false); }
  }

  const shown = data ? data.units.slice(0, limit) : [];

  return (
    <div className="ps-list">
      <div className="seg" role="group" aria-label="Status pembayaran" style={{ marginBottom: 12 }}>
        {STATUSES.map(([k, t]) => <button key={k} type="button" aria-pressed={status === k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>{t}</button>)}
      </div>
      <div className="field" style={{ marginBottom: 12 }}>
        <label className="label" htmlFor="ps-q">Cari nama</label>
        <input id="ps-q" className="input" type="search" placeholder="Nama pemilik, nama usaha, nomor unit, atau HP" value={term} onChange={(e) => setTerm(e.target.value)} />
      </div>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {!data && !error && <div className="text-muted">Memuat daftar...</div>}
      {data && (
        <>
          <p className="text-secondary" style={{ fontSize: 13.5, margin: '0 0 10px' }} aria-live="polite">
            {data.total} unit{status === 'kurang' && data.total > 0 ? `, total kekurangan ${rupiah(data.totalKurang)}` : ''}.
            {data.withoutPhone > 0 && ` ${data.withoutPhone} tanpa nomor HP.`}
          </p>
          {data.total === 0 && <div className="alert">{status === 'kurang' ? 'Tidak ada unit yang belum lunas untuk filter ini.' : 'Tidak ada unit yang cocok.'}</div>}
          <ul className="ps-units">
            {shown.map((u) => (
              <li key={u.unit_id} className="ps-unit">
                <div className="ps-unit-main">
                  <b>{u.business_name}</b>{u.unit_number && <span className="text-secondary"> · {u.unit_number}</span>}
                  <div className="text-secondary" style={{ fontSize: 13 }}>{u.owner_name} · {u.type} · {u.city}</div>
                  <div style={{ fontSize: 13 }}>
                    {u.phone ? <a href={`https://wa.me/${u.phone}`} target="_blank" rel="noopener noreferrer">{formatPhone(u.phone)}</a> : <span className="text-secondary">Nomor HP belum ada</span>}
                  </div>
                </div>
                <div className="ps-unit-amt">
                  {u.lunas ? <span className="pill ok">Lunas</span> : <><span className="pill warn">Belum lunas</span><b>{rupiah(u.kurang)}</b><Link href={`/admin/pembayaran/catat?unit=${u.unit_id}`} className="ad-linkbtn">Catat bayar</Link></>}
                </div>
              </li>
            ))}
          </ul>
          {data.units.length > limit && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setLimit((l) => l + 30)}>Tampilkan lebih banyak ({data.units.length - limit} lagi)</button>}
          {data.total > data.units.length && <p className="text-secondary" style={{ fontSize: 12.5 }}>Daftar di layar dibatasi {data.units.length} baris. Unduh Excel untuk semuanya.</p>}

          <div className="adm-actions" style={{ marginTop: 14, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={copy} disabled={data.total === 0}>Salin daftar</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={download} disabled={busy || data.total === 0}>{busy ? 'Menyiapkan...' : 'Unduh Excel'}</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setRemind((v) => !v)} aria-expanded={remind}>Kirim pengingat WhatsApp</button>
          </div>
          <div role="status" aria-live="polite" className="text-secondary" style={{ fontSize: 13, minHeight: 18, marginTop: 6 }}>{note}</div>
        </>
      )}
      {remind && <Reminder periodId={periodId} types={types} cities={cities} onClose={() => setRemind(false)} />}
    </div>
  );
}

/* ---------- Panel utama ---------- */
export default function PayStats() {
  const [periodId, setPeriodId] = useState('');
  const [types, setTypes] = useState([]);
  const [cities, setCities] = useState([]);
  const [view, setView] = useState('type');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showRows, setShowRows] = useState(false);
  const [showList, setShowList] = useState(false);

  useEffect(() => {
    let live = true;
    setLoading(true);
    apiFetch(`/admin/payment-stats?${qs({ periodId, types, cities })}`)
      .then((d) => { if (!live) return; setData(d); setError(''); })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [periodId, types, cities]);

  const toggle = (setter) => (key) => setter((arr) => (arr.includes(key) ? arr.filter((x) => x !== key) : [...arr, key]));
  const active = types.length + cities.length > 0;

  const rows = useMemo(() => {
    if (!data) return [];
    if (view === 'type') return data.byType.map((r) => ({ ...r, id: r.key, name: r.label, on: types.includes(r.key), click: () => toggle(setTypes)(r.key) }));
    if (view === 'city') return data.byCity.map((r) => ({ ...r, id: r.key, name: r.label, on: cities.includes(r.key), click: () => toggle(setCities)(r.key) }));
    return data.combos.map((r) => ({ ...r, id: r.type + r.city, name: `${r.type} · ${r.city}` }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, view, types, cities]);

  if (error && !data) return <div className="alert alert-danger" role="alert">{error}</div>;
  if (!data) return <div className="card text-muted">Memuat ringkasan iuran...</div>;
  if (!data.period) return <div className="card text-secondary">Belum ada periode iuran. Buat periodenya lebih dulu lewat laporan Excel.</div>;
  const o = data.overall;
  const labelOf = (list, k) => list.find((x) => x.key === k)?.label || k;

  return (
    <div className="card ps">
      <div className="ps-head">
        <div>
          <div className="ps-h-title">{data.period.name}</div>
          <div className="text-secondary" style={{ fontSize: 13 }}>{data.totals.owners} pemilik · {data.totals.units} unit usaha</div>
        </div>
        {data.periods.length > 1 && (
          <div className="ps-period">
            <label className="label" htmlFor="ps-period" style={{ margin: 0 }}>Tahun iuran</label>
            <select id="ps-period" className="input" value={data.period.id} onChange={(e) => { setPeriodId(e.target.value); }}>
              {data.periods.map((p) => <option key={p.id} value={p.id}>{p.name}{p.is_current ? ' (berjalan)' : ''}</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="ps-top">
        <div>
          <div className="ps-pct" aria-live="polite">{pctText(o.pct)}</div>
          <div className="ps-sub">{o.lunas} dari {o.total} unit usaha sudah lunas{o.total ? `, ${o.kurang} belum` : ''}</div>
        </div>
      </div>
      <div className="ad-bar" role="progressbar" aria-valuenow={Math.round(o.pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Persentase unit lunas"><div style={{ width: `${o.pct}%` }} /></div>

      <div className="ps-filters" role="group" aria-label="Saring unit usaha">
        <FilterMenu label="Bidang usaha" options={data.options.types} selected={types} onChange={setTypes} />
        <FilterMenu label="Kota/Kabupaten" options={data.options.cities} selected={cities} onChange={setCities} />
        {active && <button type="button" className="ad-linkbtn" onClick={() => { setTypes([]); setCities([]); }}>Reset filter</button>}
      </div>
      {active && (
        <div className="ps-tags" aria-label="Filter yang dipakai">
          {types.map((t) => <button key={'t' + t} type="button" className="ps-tag" onClick={() => toggle(setTypes)(t)} aria-label={`Lepas filter ${labelOf(data.options.types, t)}`}>{labelOf(data.options.types, t)} <span aria-hidden="true">×</span></button>)}
          {cities.map((c) => <button key={'c' + c} type="button" className="ps-tag" onClick={() => toggle(setCities)(c)} aria-label={`Lepas filter ${labelOf(data.options.cities, c)}`}>{labelOf(data.options.cities, c)} <span aria-hidden="true">×</span></button>)}
        </div>
      )}
      <p className="text-secondary" style={{ fontSize: 12.5, margin: '10px 0 0' }}>
        Dalam satu pilihan berlaku &ldquo;atau&rdquo;, antara bidang usaha dan kota berlaku &ldquo;dan&rdquo;.
      </p>

      <div className="ps-discs">
        <button type="button" className="ps-disc" aria-expanded={showRows} aria-controls="ps-rows-panel" onClick={() => setShowRows((v) => !v)}>
          <span>Rincian per bidang usaha dan kota</span><span aria-hidden="true" className="ps-caret">{showRows ? '▴' : '▾'}</span>
        </button>
        {showRows && (
          <div id="ps-rows-panel" className="ps-panel">
            <div className="seg" role="tablist" aria-label="Tampilan rincian" style={{ marginBottom: 10 }}>
              {VIEWS.map(([k, t]) => <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{t}</button>)}
            </div>
            <div className={loading ? 'ps-rows is-loading' : 'ps-rows'} aria-busy={loading}>
              {rows.length === 0 && <div className="text-secondary" style={{ padding: '12px 0' }}>Tidak ada unit usaha yang cocok dengan filter ini.</div>}
              {rows.map((r) => {
                const body = (
                  <>
                    <div className="ps-row-top"><span className="ps-name">{r.name}</span><span className="ps-num"><b>{pctText(r.pct)}</b> · {r.lunas}/{r.total}</span></div>
                    <div className="ad-bar ps-mini" aria-hidden="true"><div style={{ width: `${r.pct}%` }} /></div>
                  </>
                );
                return r.click
                  ? <button type="button" key={r.id} className={'ps-row' + (r.on ? ' on' : '')} aria-pressed={r.on} onClick={r.click} title={r.on ? 'Klik untuk melepas filter' : 'Klik untuk menambah filter'}>{body}</button>
                  : <div key={r.id} className="ps-row static">{body}</div>;
              })}
            </div>
            {view !== 'combo' && <p className="text-secondary" style={{ fontSize: 12.5, marginTop: 8 }}>Klik sebuah baris untuk menambah atau melepas filter.</p>}
            {view === 'combo' && data.combos.length >= 60 && <p className="text-secondary" style={{ fontSize: 12.5, marginTop: 8 }}>Menampilkan 60 kombinasi terbesar.</p>}
          </div>
        )}

        <button type="button" className="ps-disc" aria-expanded={showList} aria-controls="ps-list-panel" onClick={() => setShowList((v) => !v)}>
          <span>Daftar nama unit{o.kurang > 0 ? ` (${o.kurang} belum lunas)` : ''}</span><span aria-hidden="true" className="ps-caret">{showList ? '▴' : '▾'}</span>
        </button>
        {showList && <div id="ps-list-panel" className="ps-panel"><UnitList periodId={data.period.id} types={types} cities={cities} /></div>}
      </div>
    </div>
  );
}
