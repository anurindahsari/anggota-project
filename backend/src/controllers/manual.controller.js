import ExcelJS from 'exceljs';
import { query } from '../config/db.js';

async function audit(actorId, action, entity, entityId, unitId, oldV, newV, note) {
  try {
    await query(
      `INSERT INTO audit_logs (actor_id, action, entity, entity_id, unit_id, old_value, new_value, note) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [actorId, action, entity, entityId, unitId || null, oldV ? JSON.stringify(oldV) : null, newV ? JSON.stringify(newV) : null, note || null]
    );
  } catch (e) { console.error('[riwayat] gagal mencatat:', e.message); }
}

// ---------------------------------------------------------------------------
// Peserta dan kehadiran acara
// ---------------------------------------------------------------------------
async function loadAttendees(eventId) {
  const ev = (await query('SELECT id, title, event_date, location FROM events WHERE id = $1', [eventId])).rows[0];
  if (!ev) return null;
  const { rows } = await query(
    `SELECT er.id AS registration_id, o.id AS owner_id, o.full_name, o.phone, er.registered_at,
            (er.status = 'checked_in') AS attended,
            (SELECT MIN(c.checked_in_at) FROM event_checkins c WHERE c.registration_id = er.id) AS checked_in_at,
            (SELECT string_agg(bu.business_name, ', ' ORDER BY bu.business_name) FROM business_units bu WHERE bu.owner_id = o.id) AS units,
            f.rating, f.comment
     FROM event_registrations er
     JOIN owners o ON o.id = er.owner_id
     LEFT JOIN event_feedback f ON f.registration_id = er.id
     WHERE er.event_id = $1 AND er.status <> 'cancelled'
     ORDER BY o.full_name`,
    [eventId]
  );
  return { ev, rows };
}

// GET /admin/events/:id/attendees
export async function listAttendees(req, res) {
  const d = await loadAttendees(req.params.id);
  if (!d) return res.status(404).json({ error: 'Acara tidak ditemukan.' });
  const attended = d.rows.filter((r) => r.attended).length;
  const rated = d.rows.filter((r) => r.rating);
  res.json({
    event: d.ev,
    counts: { registered: d.rows.length, attended, notAttended: d.rows.length - attended, pct: d.rows.length ? Math.round((attended / d.rows.length) * 100) : 0 },
    feedback: { count: rated.length, avg: rated.length ? Math.round((rated.reduce((s, r) => s + r.rating, 0) / rated.length) * 10) / 10 : null },
    attendees: d.rows,
  });
}

// GET /admin/events/:id/attendees.xlsx
export async function exportAttendees(req, res) {
  const d = await loadAttendees(req.params.id);
  if (!d) return res.status(404).json({ error: 'Acara tidak ditemukan.' });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Peserta');
  ws.columns = [
    { header: 'Nama pemilik', key: 'full_name', width: 28 }, { header: 'Unit usaha', key: 'units', width: 40 },
    { header: 'No. HP', key: 'phone', width: 16 }, { header: 'Waktu daftar', key: 'reg', width: 20 },
    { header: 'Kehadiran', key: 'hadir', width: 14 }, { header: 'Waktu check-in', key: 'cin', width: 20 },
    { header: 'Nilai (1-5)', key: 'rating', width: 11 }, { header: 'Masukan', key: 'comment', width: 40 },
  ];
  const t = (v) => (v ? new Date(v).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '');
  d.rows.forEach((r) => ws.addRow({ ...r, phone: r.phone || '', reg: t(r.registered_at), hadir: r.attended ? 'Hadir' : 'Belum hadir', cin: t(r.checked_in_at), rating: r.rating || '', comment: r.comment || '' }));
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const safe = String(d.ev.title).replace(/[^\w\-]+/g, '-').slice(0, 40);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="peserta-${safe}.xlsx"`);
  await wb.xlsx.write(res);
  res.end();
}

// POST /admin/events/:id/attendees/:regId/checkin  (hadir tanpa QR, mis. QR hilang)
export async function manualCheckin(req, res) {
  const { id, regId } = req.params;
  const r = (await query(`SELECT er.id, er.status, o.full_name FROM event_registrations er JOIN owners o ON o.id = er.owner_id WHERE er.id = $1 AND er.event_id = $2`, [regId, id])).rows[0];
  if (!r) return res.status(404).json({ error: 'Peserta tidak ditemukan.' });
  if (r.status === 'checked_in') return res.status(409).json({ error: `${r.full_name} sudah tercatat hadir.` });
  await query(`UPDATE event_registrations SET status = 'checked_in' WHERE id = $1`, [regId]);
  await query(`INSERT INTO event_checkins (registration_id, checked_in_by) VALUES ($1,$2)`, [regId, req.ownerId]);
  await audit(req.ownerId, 'checkin_manual', 'event_registrations', regId, null, null, { event_id: id });
  res.json({ message: `${r.full_name} dicatat hadir.` });
}

// DELETE /admin/events/:id/attendees/:regId/checkin  (salah catat)
export async function undoCheckin(req, res) {
  const { id, regId } = req.params;
  const r = (await query(`SELECT er.id, er.status, o.full_name FROM event_registrations er JOIN owners o ON o.id = er.owner_id WHERE er.id = $1 AND er.event_id = $2`, [regId, id])).rows[0];
  if (!r) return res.status(404).json({ error: 'Peserta tidak ditemukan.' });
  if (r.status !== 'checked_in') return res.status(409).json({ error: `${r.full_name} belum tercatat hadir.` });
  await query(`DELETE FROM event_checkins WHERE registration_id = $1`, [regId]);
  await query(`UPDATE event_registrations SET status = 'registered' WHERE id = $1`, [regId]);
  await audit(req.ownerId, 'checkin_undone', 'event_registrations', regId, null, { attended: true }, { attended: false }, `event ${id}`);
  res.json({ message: `Kehadiran ${r.full_name} dibatalkan.` });
}

// ---------------------------------------------------------------------------
// Pembayaran manual (tunai / transfer yang tidak lewat portal)
// ---------------------------------------------------------------------------
const KINDS = { tunai: 'Tunai', transfer: 'Transfer bank', lainnya: 'Lainnya' };

async function currentPeriod(periodId) {
  if (periodId) return (await query('SELECT id, name FROM membership_periods WHERE id = $1', [periodId])).rows[0] || null;
  return (await query(`SELECT id, name FROM membership_periods ORDER BY (end_date >= now() AND start_date <= now()) DESC, start_date DESC LIMIT 1`)).rows[0] || null;
}

// GET /admin/payments/unit-status?unitId=&periodId=
export async function unitStatus(req, res) {
  const unit = (await query(
    `SELECT bu.id, bu.business_name, bu.unit_number, bu.business_type, bu.city, o.full_name AS owner_name
     FROM business_units bu JOIN owners o ON o.id = bu.owner_id WHERE bu.id = $1`, [req.query.unitId])).rows[0];
  if (!unit) return res.status(404).json({ error: 'Unit usaha tidak ditemukan.' });
  const period = await currentPeriod(req.query.periodId);
  if (!period) return res.status(404).json({ error: 'Belum ada periode iuran.' });
  const s = (await query(
    `SELECT iuran_due($2::uuid, $1::uuid) AS due,
            COALESCE((SELECT SUM(amount) FROM payments WHERE business_unit_id = $1 AND period_id = $2 AND status = 'verified'), 0) AS paid`,
    [unit.id, period.id])).rows[0];
  const due = Number(s.due), paid = Number(s.paid);
  const periods = (await query(`SELECT id, name FROM membership_periods ORDER BY start_date DESC`)).rows;
  res.json({ unit, period, periods, due, paid, kurang: Math.max(0, due - paid) });
}

// POST /admin/payments/manual { unitId, periodId, amount, kind, paidAt, reference, note }
export async function recordManualPayment(req, res) {
  const { unitId, periodId, kind, reference, note } = req.body;
  const amount = Math.round(Number(req.body.amount));
  if (!KINDS[kind]) return res.status(400).json({ error: 'Pilih cara pembayarannya.' });
  if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Nominal harus lebih dari nol.' });
  if (amount > 1_000_000_000) return res.status(400).json({ error: 'Nominal terlalu besar. Periksa lagi angkanya.' });
  const paidAt = req.body.paidAt ? new Date(`${req.body.paidAt}T12:00:00+07:00`) : new Date();
  if (Number.isNaN(paidAt.getTime())) return res.status(400).json({ error: 'Tanggal bayar tidak benar.' });
  if (paidAt.getTime() > Date.now() + 36 * 3600 * 1000) return res.status(400).json({ error: 'Tanggal bayar tidak boleh di masa depan.' });
  if (kind === 'transfer' && !String(reference || '').trim()) return res.status(400).json({ error: 'Isi nomor referensi atau keterangan transfer.' });

  const unit = (await query('SELECT id, business_name FROM business_units WHERE id = $1', [unitId])).rows[0];
  if (!unit) return res.status(404).json({ error: 'Unit usaha tidak ditemukan.' });
  const period = await currentPeriod(periodId);
  if (!period) return res.status(404).json({ error: 'Periode iuran tidak ditemukan.' });

  const label = `${KINDS[kind]}${note ? `: ${String(note).trim().slice(0, 300)}` : ''}`;
  const { rows } = await query(
    `INSERT INTO payments (business_unit_id, period_id, amount, method, status, verified_by, verified_at, unique_code, gateway_ref, note)
     VALUES ($1,$2,$3,'manual_admin','verified',$4,$5,0,$6,$7) RETURNING id`,
    [unit.id, period.id, amount, req.ownerId, paidAt, String(reference || '').trim().slice(0, 100) || null, label]
  );
  await audit(req.ownerId, 'payment_manual', 'payments', rows[0].id, unit.id, null, { amount, kind, period: period.name, reference: reference || null }, label);
  res.status(201).json({ id: rows[0].id, message: `Pembayaran ${amount.toLocaleString('id-ID')} untuk ${unit.business_name} dicatat.` });
}

// GET /admin/payments/manual  (30 terakhir)
export async function listManualPayments(req, res) {
  const { rows } = await query(
    `SELECT p.id, p.amount, p.status, p.verified_at, p.gateway_ref AS reference, p.note, p.reject_reason,
            bu.business_name, bu.unit_number, o.full_name AS owner_name, mp.name AS period_name
     FROM payments p JOIN business_units bu ON bu.id = p.business_unit_id JOIN owners o ON o.id = bu.owner_id JOIN membership_periods mp ON mp.id = p.period_id
     WHERE p.method = 'manual_admin' AND p.verified_by IS NOT NULL AND p.note IS NOT NULL
     ORDER BY p.verified_at DESC NULLS LAST, p.created_at DESC LIMIT 30`
  );
  res.json({ payments: rows });
}

// POST /admin/payments/:id/cancel { reason }  (hanya pembayaran manual yang dicatat dari sini)
export async function cancelManualPayment(req, res) {
  const reason = String(req.body.reason || '').trim();
  if (reason.length < 3) return res.status(400).json({ error: 'Tulis alasan pembatalan.' });
  const p = (await query(`SELECT id, status, method, note, amount, business_unit_id FROM payments WHERE id = $1`, [req.params.id])).rows[0];
  if (!p || p.method !== 'manual_admin' || !p.note) return res.status(404).json({ error: 'Pembayaran manual tidak ditemukan.' });
  if (p.status !== 'verified') return res.status(409).json({ error: 'Pembayaran ini sudah dibatalkan.' });
  await query(`UPDATE payments SET status = 'cancelled', reject_reason = $2 WHERE id = $1`, [p.id, `Dibatalkan admin: ${reason}`.slice(0, 500)]);
  await audit(req.ownerId, 'payment_manual_cancelled', 'payments', p.id, p.business_unit_id, { status: 'verified', amount: Number(p.amount) }, { status: 'cancelled' }, reason);
  res.json({ message: 'Pembayaran dibatalkan.' });
}
