import ExcelJS from 'exceljs';
import { query } from '../config/db.js';
import { sendWhatsApp } from '../services/wa.service.js';

// ---------------------------------------------------------------------------
// Ringkasan iuran per periode (tahun): persentase unit lunas, bisa disaring per bidang usaha dan kota,
// plus daftar nama di baliknya, unduhan Excel, dan pengingat WhatsApp.
// Dalam satu kelompok filter berlaku "atau"; antar kelompok berlaku "dan".
// ---------------------------------------------------------------------------

const arr = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]).map((x) => String(x).trim().toLowerCase()).filter(Boolean);
const rupiah = (n) => 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const nice = (t) => (t === t.toLowerCase() ? t.replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()) : t);

async function listPeriodsInfo() {
  const { rows } = await query(
    `SELECT id, name, start_date, end_date, (end_date >= now() AND start_date <= now()) AS is_current
     FROM membership_periods ORDER BY start_date DESC`
  );
  return rows;
}

// Periode yang dipakai: yang diminta; kalau tidak ada, periode yang sedang berjalan; kalau tidak ada, yang terbaru.
async function resolvePeriod(periodId) {
  const periods = await listPeriodsInfo();
  const found = periodId && periods.find((p) => p.id === periodId);
  const chosen = found || periods.find((p) => p.is_current) || periods.find((p) => new Date(p.end_date) >= new Date()) || periods[0] || null;
  return { periods, chosen };
}

// Satu baris per unit usaha (admin tidak dihitung): siapa, berapa seharusnya, berapa terbayar.
async function loadUnits(periodId) {
  const { rows } = await query(
    `SELECT bu.id AS unit_id, o.id AS owner_id, o.full_name AS owner_name, o.phone,
            bu.business_name, bu.unit_number,
            COALESCE(NULLIF(TRIM(bu.business_type), ''), 'Belum diisi') AS type_label,
            COALESCE(NULLIF(TRIM(bu.city), ''), 'Belum diisi') AS city_label,
            iuran_due($1::uuid, bu.id) AS due,
            COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.business_unit_id = bu.id AND p.period_id = $1::uuid AND p.status = 'verified'), 0) AS paid
     FROM business_units bu
     JOIN owners o ON o.id = bu.owner_id AND o.role <> 'admin'
     ORDER BY o.full_name, bu.business_name`,
    [periodId]
  );
  return rows.map((r) => ({ ...r, due: Number(r.due), paid: Number(r.paid), lunas: Number(r.paid) >= Number(r.due), kurang: Math.max(0, Number(r.due) - Number(r.paid)) }));
}

// Satukan penulisan yang beda huruf besar/kecil ("spbu" dan "SPBU") dan pakai penulisan yang paling sering.
function buildCanon(rows) {
  const canon = { type: new Map(), city: new Map() };
  const tally = (kind, label) => {
    const k = label.toLowerCase();
    const e = canon[kind].get(k) || { best: label, bestN: 0, seen: new Map() };
    e.seen.set(label, (e.seen.get(label) || 0) + 1);
    if (e.seen.get(label) > e.bestN) { e.best = label; e.bestN = e.seen.get(label); }
    canon[kind].set(k, e);
  };
  rows.forEach((r) => { tally('type', r.type_label); tally('city', r.city_label); });
  for (const m of [canon.type, canon.city]) for (const e of m.values()) e.best = nice(e.best);
  return canon;
}

function readFilters(req) {
  return { types: arr(req.query.type ?? req.body?.type), cities: arr(req.query.city ?? req.body?.city) };
}
const matches = (r, f) =>
  (f.types.length === 0 || f.types.includes(r.type_label.toLowerCase())) &&
  (f.cities.length === 0 || f.cities.includes(r.city_label.toLowerCase()));

// GET /admin/payment-stats?periodId=&type=&type=&city=
export async function getPaymentStats(req, res) {
  const { periods, chosen } = await resolvePeriod(req.query.periodId);
  const f = readFilters(req);
  if (!chosen) return res.json({ period: null, periods: [], overall: { total: 0, lunas: 0, kurang: 0, pct: 0 }, byType: [], byCity: [], combos: [], options: { types: [], cities: [] }, totals: { owners: 0, units: 0 } });

  const rows = await loadUnits(chosen.id);
  const canon = buildCanon(rows);
  const acc = () => ({ total: 0, lunas: 0 });
  const add = (a, r) => { a.total += 1; if (r.lunas) a.lunas += 1; };
  const overall = acc(), byType = new Map(), byCity = new Map(), combos = new Map();
  const typeCount = new Map(), cityCount = new Map();
  const inT = (r) => f.types.length === 0 || f.types.includes(r.type_label.toLowerCase());
  const inC = (r) => f.cities.length === 0 || f.cities.includes(r.city_label.toLowerCase());
  const owners = new Set();
  for (const r of rows) {
    const tk = r.type_label.toLowerCase(), ck = r.city_label.toLowerCase();
    owners.add(r.owner_id);
    typeCount.set(tk, (typeCount.get(tk) || 0) + 1);
    cityCount.set(ck, (cityCount.get(ck) || 0) + 1);
    if (inC(r)) add(byType.get(tk) || byType.set(tk, acc()).get(tk), r);   // daftar bidang ikut filter kota
    if (inT(r)) add(byCity.get(ck) || byCity.set(ck, acc()).get(ck), r);   // daftar kota ikut filter bidang
    if (inT(r) && inC(r)) {
      add(overall, r);
      const key = tk + '||' + ck;
      add(combos.get(key) || combos.set(key, acc()).get(key), r);
    }
  }
  const pct = (a) => (a.total ? Math.round((a.lunas / a.total) * 1000) / 10 : 0);
  const out = (m, kind) => [...m.entries()].map(([k, a]) => ({ key: k, label: canon[kind].get(k).best, ...a, kurang: a.total - a.lunas, pct: pct(a) })).sort((a, b) => b.total - a.total);
  const opt = (kind, counts) => [...canon[kind].entries()].map(([k, e]) => ({ key: k, label: e.best, count: counts.get(k) || 0 })).sort((a, b) => a.label.localeCompare(b.label));

  res.json({
    period: { id: chosen.id, name: chosen.name, start_date: chosen.start_date, end_date: chosen.end_date, is_current: chosen.is_current },
    periods: periods.map((p) => ({ id: p.id, name: p.name, is_current: p.is_current })),
    totals: { owners: owners.size, units: rows.length },
    overall: { ...overall, kurang: overall.total - overall.lunas, pct: pct(overall) },
    byType: out(byType, 'type'),
    byCity: out(byCity, 'city'),
    combos: [...combos.entries()].map(([k, a]) => { const [t, c] = k.split('||'); return { type: canon.type.get(t).best, city: canon.city.get(c).best, ...a, kurang: a.total - a.lunas, pct: pct(a) }; }).sort((a, b) => b.total - a.total).slice(0, 60),
    options: { types: opt('type', typeCount), cities: opt('city', cityCount) },
  });
}

// Daftar unit di balik persentase, sudah disaring.
async function filteredUnits(req) {
  const { chosen } = await resolvePeriod(req.query.periodId ?? req.body?.periodId);
  if (!chosen) return { chosen: null, units: [] };
  const f = readFilters(req);
  const status = String(req.query.status || req.body?.status || 'kurang');
  const rows = await loadUnits(chosen.id);
  const canon = buildCanon(rows);
  let units = rows.filter((r) => matches(r, f));
  if (status === 'kurang') units = units.filter((r) => !r.lunas);
  else if (status === 'lunas') units = units.filter((r) => r.lunas);
  units = units.map((r) => ({ ...r, type_label: canon.type.get(r.type_label.toLowerCase()).best, city_label: canon.city.get(r.city_label.toLowerCase()).best }));
  const q = String(req.query.q || '').trim().toLowerCase();
  if (q) units = units.filter((r) => `${r.owner_name} ${r.business_name} ${r.unit_number || ''} ${r.phone || ''}`.toLowerCase().includes(q));
  return { chosen, units };
}

// GET /admin/payment-stats/units?periodId=&type=&city=&status=kurang|lunas|semua&q=
export async function listPaymentUnits(req, res) {
  const { chosen, units } = await filteredUnits(req);
  res.json({
    period: chosen ? { id: chosen.id, name: chosen.name } : null,
    total: units.length,
    totalKurang: units.reduce((s, u) => s + u.kurang, 0),
    withoutPhone: units.filter((u) => !u.phone).length,
    units: units.slice(0, 300).map((u) => ({
      unit_id: u.unit_id, owner_id: u.owner_id, owner_name: u.owner_name, phone: u.phone, business_name: u.business_name,
      unit_number: u.unit_number, type: u.type_label, city: u.city_label, due: u.due, paid: u.paid, kurang: u.kurang, lunas: u.lunas,
    })),
  });
}

// GET /admin/payment-stats/units.xlsx  (filter sama)
export async function exportPaymentUnits(req, res) {
  const { chosen, units } = await filteredUnits(req);
  if (!chosen) return res.status(404).json({ error: 'Belum ada periode iuran.' });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Daftar unit');
  ws.columns = [
    { header: 'Nama pemilik', key: 'owner_name', width: 28 },
    { header: 'Nama usaha', key: 'business_name', width: 34 },
    { header: 'Nomor unit', key: 'unit_number', width: 14 },
    { header: 'Bidang usaha', key: 'type_label', width: 18 },
    { header: 'Kota/Kabupaten', key: 'city_label', width: 18 },
    { header: 'No. HP', key: 'phone', width: 16 },
    { header: 'Iuran sampai bulan ini (Rp)', key: 'due', width: 22 },
    { header: 'Sudah dibayar (Rp)', key: 'paid', width: 18 },
    { header: 'Kekurangan (Rp)', key: 'kurang', width: 18 },
    { header: 'Status', key: 'status', width: 12 },
  ];
  units.forEach((u) => ws.addRow({ ...u, phone: u.phone || '', status: u.lunas ? 'Lunas' : 'Belum lunas' }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ['G', 'H', 'I'].forEach((c) => { ws.getColumn(c).numFmt = '#,##0'; });
  const safe = String(chosen.name).replace(/[^\w\-]+/g, '-');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="daftar-iuran-${safe}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}

// --- Pengingat WhatsApp ---------------------------------------------------
// Nada dibuat bertahap: ramah dulu, lalu lebih tegas bila diminta. Pesan memuat nama, unit, dan nominal.
const TEMPLATES = {
  ramah: (n, period, lines, total) =>
    `Yth. Bapak/Ibu ${n},\n\nSalam dari Hiswana Migas DPC Surabaya. Kami ingin mengingatkan dengan hormat bahwa iuran tahun ${period} untuk unit berikut belum tercatat lunas:\n${lines}\n\nTotal kekurangan: ${total}.\n\nBila sudah membayar, mohon abaikan pesan ini atau kirim bukti transfernya lewat portal anggota. Terima kasih atas perhatiannya.`,
  tegas: (n, period, lines, total) =>
    `Yth. Bapak/Ibu ${n},\n\nIuran tahun ${period} untuk unit berikut masih belum lunas:\n${lines}\n\nTotal kekurangan: ${total}.\n\nMohon segera lakukan pembayaran dan unggah bukti transfer di portal anggota. Bila ada kendala, silakan balas pesan ini. Terima kasih.`,
};

function composeReminders(units, periodName, tone, custom) {
  const byOwner = new Map();
  for (const u of units) {
    if (!u.phone || u.lunas) continue;
    const g = byOwner.get(u.owner_id) || { owner_id: u.owner_id, name: u.owner_name, phone: u.phone, items: [] };
    g.items.push(u);
    byOwner.set(u.owner_id, g);
  }
  const make = TEMPLATES[tone] || TEMPLATES.ramah;
  const short = String(periodName).replace(/^iuran\s+/i, '');   // "Iuran 2026" -> "2026"
  return [...byOwner.values()].map((g) => {
    const lines = g.items.map((i) => `• ${i.business_name}${i.unit_number ? ` (${i.unit_number})` : ''}: ${rupiah(i.kurang)}`).join('\n');
    const total = rupiah(g.items.reduce((s, i) => s + i.kurang, 0));
    const text = custom
      ? custom.replaceAll('{nama}', g.name).replaceAll('{periode}', short).replaceAll('{unit}', lines).replaceAll('{total}', total)
      : make(g.name, short, lines, total);
    return { owner_id: g.owner_id, name: g.name, phone: g.phone, units: g.items.length, total, text };
  });
}

// POST /admin/payment-stats/remind { periodId, type[], city[], tone, message?, confirm, includeRecent }
// Tanpa confirm: hanya pratinjau (berapa penerima, contoh pesan). Dengan confirm: kirim betulan.
export async function remindUnpaid(req, res) {
  const { chosen, units } = await filteredUnits({ query: {}, body: { ...req.body, status: 'kurang' } });
  if (!chosen) return res.status(404).json({ error: 'Belum ada periode iuran.' });
  const tone = req.body.tone === 'tegas' ? 'tegas' : 'ramah';
  const custom = typeof req.body.message === 'string' && req.body.message.trim() ? req.body.message.trim().slice(0, 1500) : null;
  const all = composeReminders(units, chosen.name, tone, custom);

  // Jangan mengingatkan orang yang sama terlalu sering: lewati yang sudah diingatkan 7 hari terakhir kecuali diminta.
  const { rows: recent } = await query(
    `SELECT DISTINCT owner_id FROM payment_reminders WHERE period_id = $1 AND sent_at > now() - interval '7 days' AND owner_id = ANY($2::uuid[])`,
    [chosen.id, all.map((r) => r.owner_id)]
  );
  const recentSet = new Set(recent.map((r) => r.owner_id));
  const includeRecent = !!req.body.includeRecent;
  const targets = includeRecent ? all : all.filter((r) => !recentSet.has(r.owner_id));
  const skippedRecent = all.length - targets.length;
  const noPhone = units.filter((u) => !u.phone).length;

  if (!req.body.confirm) {
    return res.json({
      period: chosen.name, recipients: targets.length, skippedRecent, withoutPhone: noPhone,
      sample: targets[0] ? { name: targets[0].name, text: targets[0].text } : null,
    });
  }
  if (targets.length === 0) return res.status(400).json({ error: 'Tidak ada penerima yang bisa diingatkan.' });
  if (targets.length > 300) return res.status(400).json({ error: 'Terlalu banyak penerima sekaligus (maksimal 300). Persempit filter dulu.' });

  let sent = 0, failed = 0;
  for (const t of targets) {
    const ok = await sendWhatsApp(t.phone, t.text);
    if (ok) {
      sent++;
      await query(`INSERT INTO payment_reminders (owner_id, period_id, tone, sent_by) VALUES ($1,$2,$3,$4)`, [t.owner_id, chosen.id, tone, req.ownerId]);
    } else failed++;
  }
  await query(
    `INSERT INTO wa_blast_logs (message, target_filter, sent_count, failed_count, created_by) VALUES ($1,$2,$3,$4,$5)`,
    [targets[0].text.slice(0, 1000), 'pengingat_iuran', sent, failed, req.ownerId]
  );
  res.json({ message: `Pengingat terkirim ke ${sent} pemilik${failed ? `, gagal ${failed}` : ''}.`, sent, failed });
}
