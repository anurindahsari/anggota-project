import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { normalizePhone } from '../utils/phone.js';

// GET /owners/me
export async function getMe(req, res) {
  const { rows } = await query(
    `SELECT id, full_name, phone, role FROM owners WHERE id = $1`,
    [req.ownerId]
  );
  res.json({ owner: rows[0] });
}

// PATCH /owners/me  { fullName }
export async function updateMe(req, res) {
  const { fullName } = req.body;
  if (!fullName) return res.status(400).json({ error: 'Nama wajib diisi.' });

  await query(`UPDATE owners SET full_name = $1, updated_at = now() WHERE id = $2`, [
    fullName,
    req.ownerId,
  ]);
  res.json({ message: 'Profil diperbarui.' });
}

// POST /owners/me/change-phone  { password, newPhone }
// Verifikasi pakai password (bukan OTP lagi) sebelum ganti nomor.
export async function changePhone(req, res) {
  const { password, newPhone } = req.body;
  if (!password || !newPhone) {
    return res.status(400).json({ error: 'Password dan nomor baru wajib diisi.' });
  }

  const normalizedNew = normalizePhone(newPhone);
  if (!normalizedNew) return res.status(400).json({ error: 'Nomor WhatsApp baru tidak valid.' });

  const { rows } = await query('SELECT phone, password_hash FROM owners WHERE id = $1', [req.ownerId]);
  const current = rows[0];

  const match = await bcrypt.compare(password, current.password_hash);
  if (!match) return res.status(400).json({ error: 'Password salah.' });

  const clash = await query('SELECT id FROM owners WHERE phone = $1 AND id != $2', [normalizedNew, req.ownerId]);
  if (clash.rows.length > 0) {
    return res.status(409).json({ error: 'Nomor itu sudah dipakai akun lain.' });
  }

  await query('UPDATE owners SET phone = $1, updated_at = now() WHERE id = $2', [normalizedNew, req.ownerId]);
  await query(
    `INSERT INTO audit_logs (actor_id, action, entity, entity_id, old_value, new_value)
     VALUES ($1, 'phone_changed', 'owners', $1, $2, $3)`,
    [req.ownerId, JSON.stringify({ phone: current.phone }), JSON.stringify({ phone: normalizedNew })]
  );

  res.json({ message: 'Nomor WhatsApp berhasil diganti.' });
}

// POST /owners/me/change-password  { currentPassword, newPassword }
export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Password lama dan baru wajib diisi.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
  }

  const { rows } = await query('SELECT password_hash FROM owners WHERE id = $1', [req.ownerId]);
  const match = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!match) return res.status(400).json({ error: 'Password lama salah.' });

  const newHash = await bcrypt.hash(newPassword, 10);
  if (newPassword === currentPassword) return res.status(400).json({ error: 'Password baru harus berbeda dari password lama.' });
  const { rows: o } = await query('UPDATE owners SET password_hash = $1, must_change_password = false, updated_at = now() WHERE id = $2 RETURNING role', [newHash, req.ownerId]);
  // Token baru tanpa tanda wajib-ganti, supaya akun langsung bisa dipakai.
  const token = jwt.sign({ ownerId: req.ownerId, role: o[0].role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });
  res.json({ message: 'Password berhasil diganti.', token });
}

// GET /owners/me/summary
export async function getMySummary(req, res) {
  const { rows: units } = await query(
    `SELECT
       bu.id, bu.business_name, bu.unit_number,
       mp.id AS period_id, mp.name AS period_name,
       iuran_due(mp.id, bu.id) AS amount_due,
       COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'verified'), 0) AS amount_paid,
       COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'pending'), 0) AS amount_pending,
       (SELECT r.status FROM payments r
         WHERE r.business_unit_id = bu.id AND r.period_id = mp.id AND r.status IN ('pending','verified','rejected')
         ORDER BY COALESCE(r.verified_at, r.submitted_at, r.created_at) DESC LIMIT 1) AS last_status,
       (SELECT r.reject_reason FROM payments r
         WHERE r.business_unit_id = bu.id AND r.period_id = mp.id AND r.status IN ('pending','verified','rejected')
         ORDER BY COALESCE(r.verified_at, r.submitted_at, r.created_at) DESC LIMIT 1) AS last_reject_reason
     FROM business_units bu
     CROSS JOIN membership_periods mp
     LEFT JOIN payments p ON p.business_unit_id = bu.id AND p.period_id = mp.id
     WHERE bu.owner_id = $1
     GROUP BY bu.id, bu.business_name, bu.unit_number, mp.id, mp.name, mp.amount_due, bu.standard_amount_due
     ORDER BY mp.start_date DESC, bu.business_name`,
    [req.ownerId]
  );

  const result = units.map((u) => ({
    businessUnitId: u.id,
    businessName: u.business_name,
    unitNumber: u.unit_number,
    periodId: u.period_id,
    period: u.period_name,
    amountDue: Number(u.amount_due),
    amountPaid: Number(u.amount_paid),
    pendingAmount: Number(u.amount_pending),
    shortfall: Math.max(Number(u.amount_due) - Number(u.amount_paid), 0),
    status: Number(u.amount_paid) >= Number(u.amount_due) ? 'lunas' : 'kurang',
    // Hanya terisi bila bukti terakhir ditolak, supaya dashboard bisa menjelaskan alasannya.
    rejectedReason: u.last_status === 'rejected' ? (u.last_reject_reason || 'Bukti transfer belum bisa diverifikasi.') : null,
  }));

  res.json({ units: result });
}

// GET /owners/me/units/:id - detail satu badan usaha (harus milik owner yang login)
export async function getUnitDetail(req, res) {
  const { rows } = await query(
    `SELECT bu.*, COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'verified'), 0) AS total_dibayar
     FROM business_units bu
     LEFT JOIN payments p ON p.business_unit_id = bu.id
     WHERE bu.id = $1 AND bu.owner_id = $2
     GROUP BY bu.id`,
    [req.params.id, req.ownerId]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Badan usaha tidak ditemukan.' });
  res.json({ unit: rows[0] });
}

// PATCH /owners/me/units/:id  { address, city, contactEmail }
// Sengaja cuma alamat, kota, email yang bisa diedit mandiri - nama usaha/tipe/nomor unit tetap terkunci (data resmi).
export async function updateUnit(req, res) {
  const { address, city, contactEmail, activeWhatsapp } = req.body;
  const { rows } = await query('SELECT id FROM business_units WHERE id = $1 AND owner_id = $2', [req.params.id, req.ownerId]);
  if (rows.length === 0) return res.status(404).json({ error: 'Badan usaha tidak ditemukan.' });

  await query(
    `UPDATE business_units SET address = $1, city = $2, contact_email = $3, active_whatsapp = $4 WHERE id = $5`,
    [address || null, city || null, contactEmail || null, activeWhatsapp || null, req.params.id]
  );
  res.json({ message: 'Data badan usaha diperbarui.' });
}
