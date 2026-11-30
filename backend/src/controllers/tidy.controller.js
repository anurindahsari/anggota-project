import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';
import { pool, query } from '../config/db.js';

const COL = { type: 'business_type', city: 'city' };
const nice = (t) => (t === t.toLowerCase() ? t.replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()) : t);
// Kunci "kemungkinan sama": huruf kecil, tanpa tanda baca dan spasi ganda, awalan Kota/Kab. dibuang untuk kota.
function simKey(field, v) {
  let k = String(v).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (field === 'city') k = k.replace(/^(kota|kabupaten|kab)\s+/, '');
  return k.replace(/\s/g, '');
}

// GET /admin/normalize?field=type|city
export async function listVariants(req, res) {
  const field = req.query.field === 'city' ? 'city' : 'type';
  const col = COL[field];
  const { rows } = await query(
    `SELECT TRIM(${col}) AS value, COUNT(*)::int AS n FROM business_units WHERE NULLIF(TRIM(${col}), '') IS NOT NULL GROUP BY 1 ORDER BY n DESC, 1`
  );
  const empty = (await query(`SELECT COUNT(*)::int AS n FROM business_units WHERE NULLIF(TRIM(${col}), '') IS NULL`)).rows[0].n;
  const groups = new Map();
  for (const r of rows) {
    const k = simKey(field, r.value);
    const g = groups.get(k) || [];
    g.push(r);
    groups.set(k, g);
  }
  const suggestions = [...groups.values()].filter((g) => g.length > 1).map((g) => ({
    variants: g,
    total: g.reduce((s, x) => s + x.n, 0),
    suggested: nice(g[0].value),   // yang paling sering dipakai, huruf awal besar bila semuanya kecil
  })).sort((a, b) => b.total - a.total);
  res.json({ field, empty, distinct: rows.length, all: rows, suggestions });
}

// POST /admin/normalize { field, from: [..], to }
export async function mergeVariants(req, res) {
  const field = req.body.field === 'city' ? 'city' : 'type';
  const col = COL[field];
  const to = String(req.body.to || '').trim();
  const from = (Array.isArray(req.body.from) ? req.body.from : []).map((x) => String(x).trim()).filter(Boolean);
  if (!to) return res.status(400).json({ error: 'Tulis nama penulisan yang benar.' });
  if (to.length > (field === 'type' ? 50 : 100)) return res.status(400).json({ error: 'Terlalu panjang.' });
  if (from.length === 0) return res.status(400).json({ error: 'Pilih penulisan yang mau digabung.' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Catat tiap unit yang berubah ke riwayat, lalu ubah.
    await client.query(
      `INSERT INTO audit_logs (actor_id, action, entity, entity_id, unit_id, old_value, new_value, note)
       SELECT $1, 'unit_updated', 'business_units', id, id, jsonb_build_object('${col}', ${col}), jsonb_build_object('${col}', $3::text), 'Penyeragaman penulisan'
       FROM business_units WHERE TRIM(${col}) = ANY($2::text[]) AND TRIM(${col}) <> $3`,
      [req.ownerId, from, to]
    );
    const r = await client.query(`UPDATE business_units SET ${col} = $2::text WHERE TRIM(${col}) = ANY($1::text[]) AND TRIM(${col}) <> $2::text`, [from, to]);
    await client.query('COMMIT');
    res.json({ changed: r.rowCount, message: `${r.rowCount} unit usaha diseragamkan menjadi "${to}".` });
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('[tidy]', e.message);
    res.status(500).json({ error: 'Gagal menyeragamkan. Tidak ada data yang berubah.' });
  } finally { client.release(); }
}

// ---------------------------------------------------------------------------
// Cadangan data (Excel) dan pemeriksaan berkas
// ---------------------------------------------------------------------------
const uploadDir = () => path.resolve(process.env.UPLOAD_DIR || './uploads');

function sheet(wb, name, cols, rows) {
  const ws = wb.addWorksheet(name);
  ws.columns = cols.map(([header, key, width]) => ({ header, key, width: width || 20 }));
  rows.forEach((r) => ws.addRow(r));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

// GET /admin/backup.xlsx  (tanpa password)
export async function downloadBackup(req, res) {
  const q = async (sql) => (await query(sql)).rows;
  const wb = new ExcelJS.Workbook();
  sheet(wb, 'Pemilik', [['Nama', 'full_name', 28], ['No. HP', 'phone', 16], ['Peran', 'role', 10], ['Status', 'status', 10], ['Dibuat', 'created_at', 22]],
    await q(`SELECT full_name, phone, role, status, created_at FROM owners ORDER BY full_name`));
  sheet(wb, 'Unit usaha', [['Pemilik', 'owner', 26], ['Nama usaha', 'business_name', 34], ['Bidang usaha', 'business_type', 16], ['Nomor unit', 'unit_number', 14], ['Kota', 'city', 16], ['Alamat', 'address', 36], ['Email', 'contact_email', 24], ['Status', 'status', 10]],
    await q(`SELECT o.full_name AS owner, bu.business_name, bu.business_type, bu.unit_number, bu.city, bu.address, bu.contact_email, bu.status FROM business_units bu JOIN owners o ON o.id = bu.owner_id ORDER BY o.full_name, bu.business_name`));
  sheet(wb, 'Periode', [['Nama', 'name', 18], ['Mulai', 'start_date', 14], ['Selesai', 'end_date', 14], ['Iuran setahun', 'amount_due', 16]],
    await q(`SELECT name, start_date, end_date, amount_due FROM membership_periods ORDER BY start_date`));
  sheet(wb, 'Pembayaran', [['Pemilik', 'owner', 24], ['Nama usaha', 'business_name', 30], ['Periode', 'period', 14], ['Nominal', 'amount', 14], ['Kode unik', 'unique_code', 10], ['Status', 'status', 12], ['Cara', 'method', 16], ['Tanggal verifikasi', 'verified_at', 22], ['Referensi', 'gateway_ref', 18], ['Catatan', 'note', 30], ['Bukti', 'proof_url', 30]],
    await q(`SELECT o.full_name AS owner, bu.business_name, mp.name AS period, p.amount, p.unique_code, p.status, p.method, p.verified_at, p.gateway_ref, p.note, p.proof_url
             FROM payments p JOIN business_units bu ON bu.id = p.business_unit_id JOIN owners o ON o.id = bu.owner_id JOIN membership_periods mp ON mp.id = p.period_id
             ORDER BY COALESCE(p.verified_at, p.created_at)`));
  sheet(wb, 'Acara', [['Judul', 'title', 34], ['Tanggal', 'event_date', 22], ['Tempat', 'location', 26]], await q(`SELECT title, event_date, location FROM events ORDER BY event_date`));
  sheet(wb, 'Peserta acara', [['Acara', 'title', 30], ['Pemilik', 'full_name', 26], ['Status', 'status', 12], ['Waktu daftar', 'registered_at', 22]],
    await q(`SELECT e.title, o.full_name, er.status, er.registered_at FROM event_registrations er JOIN events e ON e.id = er.event_id JOIN owners o ON o.id = er.owner_id ORDER BY e.event_date, o.full_name`));
  sheet(wb, 'Riwayat', [['Waktu', 'created_at', 22], ['Oleh', 'actor', 22], ['Tindakan', 'action', 22], ['Catatan', 'note', 30], ['Sebelum', 'old_value', 30], ['Sesudah', 'new_value', 30]],
    (await q(`SELECT a.created_at, o.full_name AS actor, a.action, a.note, a.old_value, a.new_value FROM audit_logs a LEFT JOIN owners o ON o.id = a.actor_id ORDER BY a.created_at DESC LIMIT 5000`))
      .map((r) => ({ ...r, old_value: r.old_value ? JSON.stringify(r.old_value) : '', new_value: r.new_value ? JSON.stringify(r.new_value) : '' })));
  const stamp = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="cadangan-portal-${stamp}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}

// GET /admin/storage-check  - apakah berkas yang tercatat di database masih ada di server
export async function storageCheck(req, res) {
  const dir = uploadDir();
  const refs = [];
  (await query(`SELECT p.id, p.proof_url AS url, p.created_at AS at, bu.business_name AS label FROM payments p JOIN business_units bu ON bu.id = p.business_unit_id WHERE p.proof_url IS NOT NULL AND p.status <> 'rejected'`)).rows
    .forEach((r) => refs.push({ kind: 'Bukti transfer', ...r }));
  (await query(`SELECT gi.id, gi.image_url AS url, gp.created_at AS at, gp.title AS label FROM gallery_images gi JOIN gallery_posts gp ON gp.id = gi.post_id`)).rows
    .forEach((r) => refs.push({ kind: 'Foto galeri', ...r }));
  (await query(`SELECT id, notulensi_url AS url, event_date AS at, title AS label FROM events WHERE notulensi_url IS NOT NULL`)).rows
    .forEach((r) => refs.push({ kind: 'Notulensi', ...r }));

  const local = refs.filter((r) => typeof r.url === 'string' && r.url.startsWith('/uploads/'));
  const missing = local.filter((r) => !fs.existsSync(path.join(dir, r.url.replace(/^\/uploads\//, ''))));

  let files = 0, bytes = 0;
  const walk = (d) => { for (const f of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else { files++; bytes += fs.statSync(p).size; } } };
  try { walk(dir); } catch { /* abaikan */ }

  res.json({
    directory: dir,
    customDirectory: !!process.env.UPLOAD_DIR,
    files, megabytes: Math.round((bytes / 1048576) * 10) / 10,
    referenced: local.length,
    missingCount: missing.length,
    missing: missing.slice(0, 100).map((r) => ({ kind: r.kind, label: r.label, at: r.at, url: r.url })),
  });
}
