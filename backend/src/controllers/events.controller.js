import { query } from '../config/db.js';
import QRCode from 'qrcode';
import { randomUUID } from 'crypto';

// GET /events/upcoming
export async function listUpcomingEvents(req, res) {
  const { rows } = await query(
    `SELECT e.id, e.title, e.event_date, e.location, e.requires_paid_membership, e.notulensi_url, e.notulensi_uploaded_at,
            (nr.owner_id IS NOT NULL) AS notulensi_read
     FROM events e
     LEFT JOIN notulensi_reads nr ON nr.event_id = e.id AND nr.owner_id = $1
     WHERE e.event_date >= now() ORDER BY e.event_date ASC`,
    [req.ownerId]
  );
  res.json({ events: rows });
}

// GET /events/past
export async function listPastEvents(req, res) {
  const { rows } = await query(
    `SELECT e.id, e.title, e.event_date, e.location, e.notulensi_url, e.notulensi_uploaded_at,
            (nr.owner_id IS NOT NULL) AS notulensi_read
     FROM events e
     LEFT JOIN notulensi_reads nr ON nr.event_id = e.id AND nr.owner_id = $1
     WHERE e.event_date < now() ORDER BY e.event_date DESC`,
    [req.ownerId]
  );
  res.json({ events: rows });
}

// POST /events/:id/notulensi/read
export async function markNotulensiRead(req, res) {
  const { id } = req.params;
  await query(
    `INSERT INTO notulensi_reads (owner_id, event_id) VALUES ($1, $2)
     ON CONFLICT (owner_id, event_id) DO NOTHING`,
    [req.ownerId, id]
  );
  res.json({ message: 'Ditandai sudah dibaca.' });
}

// PATCH /events/:id/notulensi  (admin only)  { notulensiUrl }
export async function updateEventNotulensi(req, res) {
  const { id } = req.params;
  const { notulensiUrl } = req.body;
  if (!notulensiUrl) return res.status(400).json({ error: 'File notulensi wajib diupload.' });

  await query(
    `UPDATE events SET notulensi_url = $1, notulensi_uploaded_at = now() WHERE id = $2`,
    [notulensiUrl, id]
  );
  res.json({ message: 'Notulensi berhasil diupload.' });
}

// GET /events/public/:id  (tanpa requireAuth - buat halaman promosi yang bisa dishare ke luar)
export async function getPublicEvent(req, res) {
  const { id } = req.params;
  const { rows } = await query(
    `SELECT id, title, description, event_date, location FROM events
     WHERE id = $1 AND is_public = true`,
    [id]
  );

  if (rows.length === 0) {
    return res.status(404).json({ error: 'Event tidak ditemukan atau bukan event publik.' });
  }

  res.json({ event: rows[0] });
}

// POST /events/:id/register
// Inti dari gating: cek SEMUA unit usaha milik owner ini lunas dulu, baru generate QR.
export async function registerForEvent(req, res) {
  const { id: eventId } = req.params;
  const ownerId = req.ownerId;

  const { rows: unpaidUnits } = await query(
    `SELECT bu.business_name, COALESCE(bu.standard_amount_due, mp.amount_due) AS amount_due,
            COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'verified'), 0) AS paid
     FROM business_units bu
     CROSS JOIN membership_periods mp
     LEFT JOIN payments p ON p.business_unit_id = bu.id AND p.period_id = mp.id
     WHERE bu.owner_id = $1 AND mp.end_date >= now()
     GROUP BY bu.id, bu.business_name, mp.amount_due, bu.standard_amount_due
     HAVING COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'verified'), 0) < COALESCE(bu.standard_amount_due, mp.amount_due)`,
    [ownerId]
  );

  if (unpaidUnits.length > 0) {
    return res.status(402).json({
      error: 'Masih ada unit usaha yang belum lunas iuran.',
      unpaidUnits,
    });
  }

  const qrToken = randomUUID();
  await query(
    `INSERT INTO event_registrations (event_id, owner_id, qr_code)
     VALUES ($1, $2, $3)
     ON CONFLICT (event_id, owner_id) DO NOTHING`,
    [eventId, ownerId, qrToken]
  );

  const qrImage = await QRCode.toDataURL(qrToken);
  res.json({ message: 'Berhasil daftar event.', qrImage });
}

// POST /events/checkin  { qrCode }  (dipakai panitia)
export async function checkinByQr(req, res) {
  const { qrCode } = req.body;

  const { rows } = await query(
    `SELECT er.id, o.full_name FROM event_registrations er
     JOIN owners o ON o.id = er.owner_id
     WHERE er.qr_code = $1 AND er.status != 'checked_in'`,
    [qrCode]
  );

  if (rows.length === 0) {
    return res.status(404).json({ error: 'QR tidak valid atau sudah check-in sebelumnya.' });
  }

  await query(`UPDATE event_registrations SET status = 'checked_in' WHERE id = $1`, [rows[0].id]);
  await query(`INSERT INTO event_checkins (registration_id, checked_in_by) VALUES ($1, $2)`, [
    rows[0].id,
    req.ownerId,
  ]);

  res.json({ message: `Check-in berhasil untuk ${rows[0].full_name}.` });
}

// POST /events/:id/feedback  { rating, comment }
export async function submitFeedback(req, res) {
  const { id: eventId } = req.params;
  const { rating, comment } = req.body;

  const { rows } = await query(
    `SELECT id FROM event_registrations WHERE event_id = $1 AND owner_id = $2`,
    [eventId, req.ownerId]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Kamu belum terdaftar di event ini.' });

  await query(
    `INSERT INTO event_feedback (registration_id, rating, comment) VALUES ($1, $2, $3)`,
    [rows[0].id, rating, comment]
  );

  res.json({ message: 'Terima kasih atas feedback-nya.' });
}

// POST /events  (admin only)  { title, description, eventDate, location, requiresPaidMembership, isPublic }
export async function createEventAdmin(req, res) {
  const { title, description, eventDate, location, requiresPaidMembership, isPublic } = req.body;
  if (!title || !eventDate) return res.status(400).json({ error: 'Judul dan tanggal wajib diisi.' });

  const { rows } = await query(
    `INSERT INTO events (title, description, event_date, location, requires_paid_membership, is_public, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [title, description || null, eventDate, location || null, requiresPaidMembership !== false, !!isPublic, req.ownerId]
  );

  res.json({ message: 'Acara berhasil dibuat.', eventId: rows[0].id });
}
