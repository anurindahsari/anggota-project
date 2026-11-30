'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '../../../lib/api';
import { useAuthGuard } from '../../../lib/useAuthGuard';
import PublicNav from '../../../components/PublicNav';

const TABS = [['type', 'Bidang usaha'], ['city', 'Kota/Kabupaten']];

// Pilih beberapa penulisan, tulis yang benar, lalu gabungkan. Ada konfirmasi sebelum data berubah.
function MergeBox({ field, variants, initialTarget, idp, onDone, compact }) {
  const [picked, setPicked] = useState(variants.map((v) => v.value));
  const [target, setTarget] = useState(initialTarget);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const toggle = (v) => setPicked((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]));
  const count = variants.filter((v) => picked.includes(v.value) && v.value !== target.trim()).reduce((s, v) => s + v.n, 0);

  async function go() {
    setBusy(true); setError('');
    try { const d = await apiFetch('/admin/normalize', { method: 'POST', body: JSON.stringify({ field, from: picked, to: target }) }); onDone(d.message); }
    catch (e) { setError(e.message); setConfirming(false); } finally { setBusy(false); }
  }
  return (
    <div>
      <fieldset className="ps-tone" style={{ marginBottom: 8 }}>
        <legend className="label">Penulisan yang digabung</legend>
        {variants.map((v, i) => (
          <label key={v.value} className="check" style={{ minHeight: 40, padding: '6px 0' }}>
            <input type="checkbox" checked={picked.includes(v.value)} onChange={() => toggle(v.value)} /> <span>{v.value} <span className="text-secondary">({v.n} unit)</span></span>
          </label>
        ))}
      </fieldset>
      <div className="field" style={{ marginBottom: 10 }}>
        <label className="label" htmlFor={`${idp}-to`}>Jadikan penulisan ini</label>
        <input id={`${idp}-to`} className="input" value={target} onChange={(e) => { setTarget(e.target.value); setConfirming(false); }} />
      </div>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {!confirming && <button type="button" className="btn btn-primary btn-sm" disabled={!target.trim() || picked.length === 0 || count === 0} onClick={() => setConfirming(true)}>{count === 0 ? 'Tidak ada yang berubah' : `Periksa dan gabungkan ${count} unit`}</button>}
      {confirming && (
        <div className="alert" role="alertdialog" aria-label="Konfirmasi penyeragaman" style={{ background: '#FFF6E0', border: '1px solid #F2D48A', color: '#5C4100' }}>
          <b>Ubah {count} unit usaha menjadi &ldquo;{target.trim()}&rdquo;?</b>
          <p style={{ margin: '6px 0 12px', fontSize: 14 }}>Perubahan tiap unit tercatat di riwayat perubahan.</p>
          <div className="adm-actions">
            <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={go}>{busy ? 'Mengubah...' : 'Ya, gabungkan'}</button>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirming(false)}>Batal</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RapikanDataPage() {
  const ready = useAuthGuard();
  const [field, setField] = useState('type');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [custom, setCustom] = useState([]);
  const [rev, setRev] = useState(0);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    setData(null); setCustom([]);
    apiFetch(`/admin/normalize?field=${field}`).then((d) => live && (setData(d), setError(''))).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [ready, field, rev]);

  const done = (msg) => { setNotice(msg); setRev((r) => r + 1); };
  const label = field === 'type' ? 'bidang usaha' : 'kota atau kabupaten';
  const toggleCustom = (v) => setCustom((c) => (c.includes(v) ? c.filter((x) => x !== v) : [...c, v]));

  if (!ready) return null;

  return (
    <div>
      <PublicNav />
      <div style={{ maxWidth: 960, margin: '0 auto', padding: '16px 20px 0' }}>
        <Link href="/admin" className="backlink"><span aria-hidden="true">←</span> Kembali ke Dashboard Admin</Link>
      </div>
      <div className="page pgx">
        <h1 className="page-title">Seragamkan penulisan</h1>
        <p className="page-subtitle">Penulisan yang berbeda untuk hal yang sama (misal &ldquo;spbu&rdquo;, &ldquo;SPBU&rdquo;, &ldquo;S.P.B.U&rdquo;) membuat persentase iuran terpecah. Gabungkan di sini, tidak perlu mengubah satu per satu.</p>

        <div className="seg" role="tablist" aria-label="Pilih isian" style={{ marginBottom: 16 }}>
          {TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={field === k} className={field === k ? 'on' : ''} onClick={() => { setField(k); setNotice(''); setShowAll(false); }}>{t}</button>)}
        </div>

        {notice && <div className="alert alert-success" role="status">{notice}</div>}
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {!data && !error && <div className="text-muted">Memuat...</div>}

        {data && (
          <>
            <p className="text-secondary" style={{ fontSize: 14 }}>{data.distinct} penulisan {label} berbeda{data.empty > 0 ? `, dan ${data.empty} unit belum diisi (lengkapi lewat Data anggota)` : ''}.</p>

            <h2 className="ad-h2">Kemungkinan sama{data.suggestions.length ? ` (${data.suggestions.length})` : ''}</h2>
            {data.suggestions.length === 0 && <div className="card text-secondary">Tidak ada penulisan yang mirip. {label.charAt(0).toUpperCase() + label.slice(1)} sudah seragam.</div>}
            <div className="stack">
              {data.suggestions.map((g, i) => (
                <div className="card" key={g.variants.map((v) => v.value).join('|')}>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>{g.variants.length} penulisan, {g.total} unit</div>
                  <MergeBox field={field} variants={g.variants} initialTarget={g.suggested} idp={`sg${i}`} onDone={done} />
                </div>
              ))}
            </div>

            <button type="button" className="ps-disc" style={{ marginTop: 20 }} aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
              <span>Semua penulisan ({data.all.length}), gabungkan sendiri</span><span aria-hidden="true" className="ps-caret">{showAll ? '▴' : '▾'}</span>
            </button>
            {showAll && (
              <div className="ps-panel">
                <p className="text-secondary" style={{ fontSize: 13.5 }}>Centang penulisan yang sebenarnya sama, lalu isi penulisan yang benar. Satu penulisan saja juga boleh, untuk mengganti namanya.</p>
                <ul className="ps-units">
                  {data.all.map((v) => (
                    <li key={v.value} className="ps-unit" style={{ alignItems: 'center' }}>
                      <label className="check" style={{ minHeight: 40, padding: 0, flex: 1 }}><input type="checkbox" checked={custom.includes(v.value)} onChange={() => toggleCustom(v.value)} /> <span>{v.value}</span></label>
                      <span className="text-secondary" style={{ fontSize: 13.5 }}>{v.n} unit</span>
                    </li>
                  ))}
                </ul>
                {custom.length > 0 && (
                  <div className="card" style={{ marginTop: 12 }}>
                    <MergeBox key={custom.join('|')} field={field} variants={data.all.filter((v) => custom.includes(v.value))} initialTarget={data.all.find((v) => custom.includes(v.value))?.value || ''} idp="cu" onDone={done} />
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
