import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { normalizePhone } from '../utils/phone.js';
import { sendWhatsApp } from '../services/wa.service.js';

// Catat ke riwayat hanya kolom yang benar-benar berubah. Gagal mencatat tidak boleh menggagalkan penyimpanan.
async function logDiff(actorId, action, entity, entityId, unitId, before, patch) {
  try {
    if (!before) return;
    const oldV = {}, newV = {};
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === null || v === '') continue;
      if (String(before[k] ?? '') !== String(v)) { oldV[k] = before[k] ?? null; newV[k] = v; }
    }
    if (Object.keys(newV).length === 0) return;
    await query(
      `INSERT INTO audit_logs (actor_id, action, entity, entity_id, unit_id, old_value, new_value) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [actorId, action, entity, entityId, unitId, JSON.stringify(oldV), JSON.stringify(newV)]
    );
  } catch (e) { console.error('[riwayat] gagal mencatat:', e.message); }
}

// GET /admin/summary
// Angka ringkas buat ditaruh di kartu-kartu dashboard admin.
export async function getDashboardSummary(req, res) {
  const { rows: totals } = await query(`
    SELECT
      (SELECT COUNT(*) FROM owners) AS total_owners,
      (SELECT COUNT(*) FROM business_units) AS total_units
  `);

  // Status lunas/kurang dihitung untuk periode iuran yang sedang berjalan
  const { rows: periodStatus } = await query(`
    SELECT
      mp.id, mp.name, mp.amount_due,
      COUNT(bu.id) AS total_units,
      COUNT(bu.id) FILTER (
        WHERE COALESCE((
          SELECT SUM(p.amount) FROM payments p
          WHERE p.business_unit_id = bu.id AND p.period_id = mp.id AND p.status = 'verified'
        ), 0) >= iuran_due(mp.id, bu.id)
      ) AS units_lunas
    FROM membership_periods mp
    CROSS JOIN business_units bu
    WHERE mp.end_date >= now()
    GROUP BY mp.id, mp.name, mp.amount_due
    ORDER BY mp.start_date DESC
    LIMIT 1
  `);

  const { rows: revenue } = await query(`
    SELECT date_trunc('month', verified_at) AS month, SUM(amount) AS total
    FROM payments
    WHERE status = 'verified' AND verified_at >= now() - interval '6 months'
    GROUP BY 1 ORDER BY 1
  `);

  res.json({
    totals: totals[0],
    currentPeriod: periodStatus[0] || null,
    revenueByMonth: revenue,
  });
}

// GET /admin/flagged
// Daftar owner & unit usaha yang data_issues-nya tidak kosong, buat halaman "perlu dilengkapi".
export async function getFlaggedData(req, res) {
  const { rows: owners } = await query(
    `SELECT id, full_name, phone, data_issues FROM owners WHERE data_issues != '{}' ORDER BY full_name`
  );
  const { rows: units } = await query(
    `SELECT id, business_name, business_type, owner_id, data_issues
     FROM business_units WHERE data_issues != '{}' ORDER BY business_name`
  );

  res.json({ owners, businessUnits: units });
}

// GET /admin/export/payments?periodId=...
// Export CSV rekap pembayaran untuk laporan pertanggungjawaban.
export async function exportPaymentsCsv(req, res) {
  const { periodId } = req.query;

  const { rows } = await query(
    `SELECT
       o.full_name, bu.business_name, bu.business_type, bu.unit_number,
       mp.name AS period, p.amount, p.unique_code, (p.amount + p.unique_code) AS total_transfer,
       p.method, p.status, p.verified_at
     FROM payments p
     JOIN business_units bu ON bu.id = p.business_unit_id
     JOIN owners o ON o.id = bu.owner_id
     JOIN membership_periods mp ON mp.id = p.period_id
     WHERE ($1::uuid IS NULL OR p.period_id = $1)
       AND p.status IN ('pending','verified','rejected')
     ORDER BY o.full_name`,
    [periodId || null]
  );

  const header = 'nama_pemilik,nama_usaha,bidang_usaha,nomor_unit,periode,iuran,kode_unik,total_transfer,metode,status,tanggal_verifikasi\n';
  const csvBody = rows
    .map((r) =>
      [r.full_name, r.business_name, r.business_type, r.unit_number, r.period, r.amount, r.unique_code, r.total_transfer, r.method, r.status, r.verified_at]
        .map((v) => `"${v ?? ''}"`)
        .join(',')
    )
    .join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="rekap-pembayaran.csv"');
  res.send(header + csvBody);
}

// GET /admin/owners?search=...
// List semua owner + unit usaha mereka, buat halaman kelola data anggota.
export async function listOwnersAdmin(req, res) {
  const { search } = req.query;
  const params = [];
  let where = '';
  const term = (search || '').trim();
  if (term) {
    // Cari di nama pemilik, nomor HP (0812... dianggap sama dengan 62812...), nama usaha, dan nomor unit.
    let digits = term.replace(/\D/g, '');
    if (digits.startsWith('0')) digits = '62' + digits.slice(1);
    params.push(`%${term}%`);
    let cond = `o2.full_name ILIKE $1 OR b2.business_name ILIKE $1 OR b2.unit_number ILIKE $1`;
    if (digits.length >= 3) {
      params.push(`%${digits}%`);
      cond += ` OR o2.phone LIKE $2`;
    }
    where = `WHERE o.id IN (SELECT o2.id FROM owners o2 LEFT JOIN business_units b2 ON b2.owner_id = o2.id WHERE ${cond})`;
  }

  const { rows } = await query(
    `SELECT o.id, o.full_name, o.phone, o.role, o.status, (o.password_hash IS NOT NULL) AS has_password, o.must_change_password,
       COALESCE(
         json_agg(
           json_build_object(
             'id', bu.id, 'business_name', bu.business_name, 'business_type', bu.business_type,
             'unit_number', bu.unit_number, 'address', bu.address, 'city', bu.city,
             'contact_email', bu.contact_email, 'status', bu.status
           ) ORDER BY bu.business_name
         ) FILTER (WHERE bu.id IS NOT NULL), '[]'
       ) AS business_units
     FROM owners o
     LEFT JOIN business_units bu ON bu.owner_id = o.id
     ${where}
     GROUP BY o.id
     ORDER BY o.full_name
     LIMIT 100`,
    params
  );
  const { rows: cnt } = await query(
    `SELECT COUNT(*)::int AS n FROM owners o ${where}`,
    params
  );

  res.json({ owners: rows, total: cnt[0].n });
}

// PATCH /admin/owners/:id  { fullName, phone, status }
export async function updateOwnerAdmin(req, res) {
  const { id } = req.params;
  const { fullName, phone, status } = req.body;

  const before = (await query('SELECT full_name, phone, status FROM owners WHERE id = $1', [id])).rows[0];
  await query(
    `UPDATE owners SET
       full_name = COALESCE($2, full_name),
       phone = COALESCE($3, phone),
       status = COALESCE($4, status),
       updated_at = now()
     WHERE id = $1`,
    [id, fullName || null, phone || null, status || null]
  );
  await logDiff(req.ownerId, 'owner_updated', 'owners', id, null, before, { full_name: fullName, phone, status });

  res.json({ message: 'Data pemilik diperbarui.' });
}

// PATCH /admin/business-units/:id
export async function updateBusinessUnitAdmin(req, res) {
  const { id } = req.params;
  const { businessName, businessType, unitNumber, address, city, contactEmail, status } = req.body;

  const before = (await query('SELECT business_name, business_type, unit_number, address, city, contact_email, status FROM business_units WHERE id = $1', [id])).rows[0];
  await query(
    `UPDATE business_units SET
       business_name = COALESCE($2, business_name),
       business_type = COALESCE($3, business_type),
       unit_number = COALESCE($4, unit_number),
       address = COALESCE($5, address),
       city = COALESCE($6, city),
       contact_email = COALESCE($7, contact_email),
       status = COALESCE($8, status)
     WHERE id = $1`,
    [id, businessName || null, businessType || null, unitNumber || null, address || null, city || null, contactEmail || null, status || null]
  );
  await logDiff(req.ownerId, 'unit_updated', 'business_units', id, id, before, {
    business_name: businessName, business_type: businessType, unit_number: unitNumber, address, city, contact_email: contactEmail, status,
  });

  res.json({ message: 'Data unit usaha diperbarui.' });
}

// GET /admin/business-units/breakdown
// Rincian jumlah badan usaha per bidang usaha & kota, buat diklik dari kartu "Total unit usaha".
export async function getBusinessUnitBreakdown(req, res) {
  const { rows } = await query(`
    SELECT business_type, COALESCE(NULLIF(city, ''), '(kota belum diisi)') AS city, COUNT(*) AS total
    FROM business_units
    GROUP BY business_type, city
    ORDER BY business_type, total DESC
  `);
  res.json({ breakdown: rows });
}

// ---------------------------------------------------------------------------
// Tambah anggota/unit dari web dan buat password sementara.
// ---------------------------------------------------------------------------
async function audit(actorId, action, entity, entityId, unitId, newValue) {
  try {
    await query(
      `INSERT INTO audit_logs (actor_id, action, entity, entity_id, unit_id, new_value) VALUES ($1,$2,$3,$4,$5,$6)`,
      [actorId, action, entity, entityId, unitId || null, newValue ? JSON.stringify(newValue) : null]
    );
  } catch (e) { console.error('[riwayat] gagal mencatat:', e.message); }
}

// 12 karakter acak yang aman, tanpa huruf/angka yang mirip (0/O, 1/l/I) supaya mudah dibaca lewat WhatsApp.
const PW_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function tempPassword() {
  let out = '';
  for (let i = 0; i < 12; i++) out += PW_CHARS[crypto.randomInt(PW_CHARS.length)];
  return out;
}
const loginUrl = () => (process.env.APP_URL || 'https://www.hiswanamigassby.com').replace(/\/$/, '') + '/login';

async function setTempPassword(ownerId) {
  const pw = tempPassword();
  const hash = await bcrypt.hash(pw, 10);
  await query('UPDATE owners SET password_hash = $1, must_change_password = true, updated_at = now() WHERE id = $2', [hash, ownerId]);
  return pw;
}
async function sendCredentials(owner, pw, firstTime) {
  const intro = firstTime ? 'akun situs anggota Hiswana Migas DPC Surabaya Anda sudah dibuat.' : 'password situs anggota Hiswana Migas DPC Surabaya Anda sudah direset.';
  const msg = `Yth. Bapak/Ibu ${owner.full_name},\n\n${intro}\n\nNomor masuk: ${owner.phone}\nPassword sementara: ${pw}\n\nBuka ${loginUrl()} lalu masuk. Anda akan diminta membuat password baru sendiri. Jangan bagikan password sementara ini ke siapa pun.`;
  return sendWhatsApp(owner.phone, msg);
}

// POST /admin/owners { fullName, phone, sendWhatsApp }
export async function createOwnerAdmin(req, res) {
  const fullName = String(req.body.fullName || '').trim();
  const phone = normalizePhone(req.body.phone);
  if (fullName.length < 2) return res.status(400).json({ error: 'Nama pemilik wajib diisi.' });
  if (!phone) return res.status(400).json({ error: 'Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.' });
  const dup = (await query('SELECT full_name FROM owners WHERE phone = $1', [phone])).rows[0];
  if (dup) return res.status(409).json({ error: `Nomor ini sudah terdaftar atas nama ${dup.full_name}.` });

  const { rows } = await query(
    `INSERT INTO owners (full_name, phone, role, status) VALUES ($1,$2,'owner','active') RETURNING id, full_name, phone`,
    [fullName, phone]
  );
  const owner = rows[0];
  const pw = await setTempPassword(owner.id);
  await audit(req.ownerId, 'owner_created', 'owners', owner.id, null, { full_name: fullName, phone });
  const waSent = req.body.sendWhatsApp ? await sendCredentials(owner, pw, true) : null;
  res.status(201).json({ owner, tempPassword: pw, waSent, message: 'Pemilik ditambahkan.' });
}

// POST /admin/owners/:id/units { businessName, businessType, unitNumber, address, city, contactEmail }
export async function createUnitAdmin(req, res) {
  const { id } = req.params;
  const b = req.body;
  const businessName = String(b.businessName || '').trim();
  const businessType = String(b.businessType || '').trim();
  if (!businessName) return res.status(400).json({ error: 'Nama usaha wajib diisi.' });
  if (!businessType) return res.status(400).json({ error: 'Bidang usaha wajib diisi.' });
  const o = (await query('SELECT id FROM owners WHERE id = $1', [id])).rows[0];
  if (!o) return res.status(404).json({ error: 'Pemilik tidak ditemukan.' });
  const unitNumber = String(b.unitNumber || '').trim() || null;
  const address = String(b.address || '').trim() || null;
  const issues = [];
  if (!unitNumber) issues.push('missing_unit_number');
  if (!address) issues.push('missing_address');
  const { rows } = await query(
    `INSERT INTO business_units (owner_id, business_name, business_type, unit_number, address, city, contact_email, data_issues)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [id, businessName, businessType, unitNumber, address, String(b.city || '').trim() || null, String(b.contactEmail || '').trim() || null, issues]
  );
  await audit(req.ownerId, 'unit_created', 'business_units', rows[0].id, rows[0].id, { business_name: businessName, business_type: businessType, unit_number: unitNumber });
  res.status(201).json({ id: rows[0].id, message: 'Unit usaha ditambahkan.' });
}

// POST /admin/owners/:id/reset-password { sendWhatsApp }
export async function resetOwnerPassword(req, res) {
  const { id } = req.params;
  const owner = (await query('SELECT id, full_name, phone, role FROM owners WHERE id = $1', [id])).rows[0];
  if (!owner) return res.status(404).json({ error: 'Pemilik tidak ditemukan.' });
  if (String(owner.id) === String(req.ownerId)) return res.status(403).json({ error: 'Password akun Anda sendiri diganti lewat menu profil, bukan dari sini.' });
  if (!owner.phone) return res.status(400).json({ error: 'Pemilik ini belum punya nomor WhatsApp. Isi nomornya dulu.' });
  const pw = await setTempPassword(owner.id);
  await audit(req.ownerId, 'password_reset', 'owners', owner.id, null, { by_admin: true });
  const waSent = req.body.sendWhatsApp ? await sendCredentials(owner, pw, false) : null;
  res.json({ tempPassword: pw, waSent, message: 'Password sementara dibuat. Pemilik wajib menggantinya saat masuk.' });
}

// POST /admin/owners/bulk-reset { confirm, sendWhatsApp }
// Tanpa confirm: hanya pratinjau jumlah. Dengan confirm: tiap pemilik non-admin yang punya nomor
// mendapat password sementara BERBEDA, wajib diganti saat masuk. Password hanya ada di respons ini.
export async function bulkResetPasswords(req, res) {
  const rows = (await query(
    `SELECT id, full_name, phone, (password_hash IS NOT NULL) AS has_password
       FROM owners WHERE role <> 'admin' AND id <> $1 ORDER BY full_name`, [req.ownerId])).rows;
  const target = rows.filter((o) => o.phone);
  const noPhone = rows.length - target.length;
  if (!req.body.confirm) {
    return res.json({ total: target.length, withPassword: target.filter((o) => o.has_password).length, noPhone });
  }
  if (target.length > 500) return res.status(400).json({ error: 'Terlalu banyak (maks 500 sekaligus).' });
  const sendWa = !!req.body.sendWhatsApp;
  const out = [];
  for (const o of target) {
    const pw = await setTempPassword(o.id);
    await audit(req.ownerId, 'password_reset', 'owners', o.id, null, { by_admin: true, bulk: true });
    let wa = null;
    if (sendWa) { try { wa = await sendCredentials(o, pw, false); } catch { wa = false; } }
    out.push({ name: o.full_name, phone: o.phone, password: pw, wa });
  }
  res.json({ done: out.length, noPhone, rows: out });
}
