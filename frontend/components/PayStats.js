'use client';

import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';

const VIEWS = [['type', 'Per bidang usaha'], ['city', 'Per kota'], ['combo', 'Gabungan']];
const pctText = (n) => `${String(n).replace('.', ',')}%`;

function Chips({ label, options, selected, onToggle, limit = 12 }) {
  const [all, setAll] = useState(false);
  const shown = all ? options : options.slice(0, limit);
  return (
    <div className="ps-group">
      <div className="ps-group-h">{label}{selected.length > 0 && <span className="pill">{selected.length} dipilih</span>}</div>
      <div className="chips" role="group" aria-label={label}>
        {shown.map((o) => (
          <button key={o.key} type="button" className={'chip' + (selected.includes(o.key) ? ' on' : '')} aria-pressed={selected.includes(o.key)} onClick={() => onToggle(o.key)}>{o.label}</button>
        ))}
        {options.length > limit && (
          <button type="button" className="ad-linkbtn" onClick={() => setAll((v) => !v)}>{all ? 'Ringkas' : `Tampilkan semua (${options.length})`}</button>
        )}
      </div>
    </div>
  );
}

export default function PayStats() {
  const [types, setTypes] = useState([]);
  const [cities, setCities] = useState([]);
  const [view, setView] = useState('type');
  const [data, setData] = useState(null);
  const [options, setOptions] = useState({ types: [], cities: [] });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams();
    types.forEach((t) => q.append('type', t));
    cities.forEach((c) => q.append('city', c));
    setLoading(true);
    let live = true;
    apiFetch(`/admin/payment-stats?${q.toString()}`)
      .then((d) => { if (!live) return; setData(d); setError(''); setOptions((o) => (o.types.length ? o : d.options)); })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [types, cities]);

  const toggle = (setter) => (key) => setter((arr) => (arr.includes(key) ? arr.filter((x) => x !== key) : [...arr, key]));
  const active = types.length + cities.length > 0;
  const labelOf = (list, k) => list.find((o) => o.key === k)?.label || k;

  const rows = useMemo(() => {
    if (!data) return [];
    if (view === 'type') return data.byType.map((r) => ({ ...r, id: r.key, name: r.label, on: types.includes(r.key), click: () => toggle(setTypes)(r.key) }));
    if (view === 'city') return data.byCity.map((r) => ({ ...r, id: r.key, name: r.label, on: cities.includes(r.key), click: () => toggle(setCities)(r.key) }));
    return data.combos.map((r) => ({ ...r, id: r.type + r.city, name: `${r.type} · ${r.city}` }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, view, types, cities]);

  if (error && !data) return <div className="alert alert-danger" role="alert">{error}</div>;
  if (!data) return <div className="card text-muted">Memuat persentase iuran...</div>;
  const o = data.overall;

  return (
    <div className="card ps">
      <div className="ps-top">
        <div>
          <div className="ps-pct" aria-live="polite">{pctText(o.pct)}</div>
          <div className="ps-sub">{o.lunas} dari {o.total} unit usaha sudah lunas{data.period ? ` (${data.period})` : ''}{o.total ? `, ${o.kurang} belum` : ''}</div>
        </div>
        {active && <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setTypes([]); setCities([]); }}>Reset filter</button>}
      </div>
      <div className="ad-bar" role="progressbar" aria-valuenow={Math.round(o.pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Persentase unit lunas"><div style={{ width: `${o.pct}%` }} /></div>

      <p className="text-secondary" style={{ fontSize: 13.5, margin: '14px 0 4px' }}>
        Pilih satu atau beberapa bidang usaha dan kota. Pilihan digabung: hasilnya hanya unit yang cocok dengan bidang <b>dan</b> kotanya.
        {active && <> Sedang disaring: <b>{[...types.map((t) => labelOf(options.types, t)), ...cities.map((c) => labelOf(options.cities, c))].join(', ')}</b>.</>}
      </p>
      <Chips label="Bidang usaha" options={options.types} selected={types} onToggle={toggle(setTypes)} />
      <Chips label="Kota/Kabupaten" options={options.cities} selected={cities} onToggle={toggle(setCities)} />

      <div className="seg" role="tablist" aria-label="Tampilan rincian" style={{ margin: '16px 0 10px' }}>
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
      {view !== 'combo' && <p className="text-secondary" style={{ fontSize: 12.5, marginTop: 8 }}>Klik sebuah baris untuk menambah atau melepas filter. Angka di daftar bidang ikut filter kota, dan sebaliknya.</p>}
      {view === 'combo' && data.combos.length >= 60 && <p className="text-secondary" style={{ fontSize: 12.5, marginTop: 8 }}>Menampilkan 60 kombinasi terbesar.</p>}
    </div>
  );
}
